
import { normalizeSlug } from '../../shared/utils/catalog-slug'
import { type AddonManifest, AddonManifestError, addonMeta, readAddonManifest } from './addon-manifest'
import { openZip } from './zip'
import type { ProjectType, VersionChannel } from '../../shared/utils/catalog-types'
import { channelFromVersion, versionFromFilename } from '../../shared/utils/version-from-filename'
import { expandRange, minecraftVersions, releaseIds } from './game-versions'
import { type ModInfo, type PackFile, readArchiveInfo } from './mod-manifest'
import { type SchematicInfo, parseSchematic, schematicGrid } from './schematic'
import { previewDocument, previewKey, voxelize } from './schematic-voxels'
import { storeDerived } from './content-store'

export interface UploadAnalysis {
  detected: ProjectType | null
  title: string | null
  slug: string | null
  summary: string | null
  version: string | null
  channel: VersionChannel
  license: string | null
  links: Record<string, string>
  loaders: string[]
  gameVersionRange: string | null
  gameVersions: string[]
  environment: string[]
  packFiles: PackFile[]
  meta: Record<string, unknown>
  // Translation keys with parameters, not sentences — the client decides the
  // language, and the server has no idea which one that is.
  warnings: Array<{ code: string, params: Record<string, string> }>
}

function blank(): UploadAnalysis {
  return {
    detected: null,
    title: null,
    slug: null,
    summary: null,
    version: null,
    channel: 'release',
    license: null,
    links: {},
    loaders: [],
    gameVersionRange: null,
    gameVersions: [],
    environment: [],
    packFiles: [],
    meta: {},
    warnings: [],
  }
}

function fromArchive(info: ModInfo, releases: string[]): UploadAnalysis {
  const out = blank()

  out.title = info.name
  out.slug = info.name ? normalizeSlug(info.name) : null
  out.summary = info.description?.slice(0, 400) ?? null
  out.version = info.version
  out.license = info.license
  out.links = info.links
  out.gameVersionRange = info.gameVersionRange
  out.gameVersions = expandRange(info.gameVersionRange, releases)

  if (info.kind === 'mod') {
    out.detected = 'mod'
    out.loaders = info.loaders
    out.environment = info.environment === 'client'
      ? ['client']
      : info.environment === 'server' ? ['server'] : ['client', 'server']
    out.meta = { modId: info.modId, environment: info.environment }
    // Quilt loads Fabric mods unchanged, so a Fabric jar is usable on both and
    // saying so is a fact about the loader, not a guess about the mod.
    if (info.loaders.includes('fabric')) out.loaders = ['fabric', 'quilt']
  }

  if (info.kind === 'plugin') {
    out.detected = 'plugin'
    out.loaders = info.loaders
    out.environment = ['server']
    out.meta = { pluginId: info.modId }
  }

  if (info.kind === 'modpack') {
    out.detected = 'modpack'
    out.loaders = info.loaders
    out.meta = { fileCount: info.packFiles.length }
    out.packFiles = info.packFiles
    if (!info.packFiles.length) {
      out.warnings.push({ code: 'catalog.warn.emptyModpack', params: {} })
    }
  }

  if (info.kind === 'shader') {
    out.detected = 'shader'
    out.loaders = info.shaderEngines
    out.environment = ['client']
    out.meta = { engines: info.shaderEngines }
  }

  if (info.kind === 'resourcepack') {
    out.detected = 'resourcepack'
    out.loaders = ['minecraft']
    out.environment = ['client']
    out.meta = { packFormat: info.packFormat }
    out.summary ??= info.description
  }

  if (info.kind === 'datapack') {
    out.detected = 'datapack'
    out.loaders = ['datapack']
    out.environment = ['server']
    out.meta = { packFormat: info.packFormat }
    out.summary ??= info.description
    out.warnings.push({ code: 'catalog.warn.datapack', params: {} })
  }

  if (info.multiPlatform) {
    out.warnings.push({
      code: 'catalog.warn.multiPlatform',
      params: { loaders: info.loaders.join(', ') },
    })
  }

  if (!out.gameVersions.length && out.gameVersionRange) {
    out.warnings.push({
      code: 'catalog.warn.unresolvedRange',
      params: { range: out.gameVersionRange },
    })
  }
  if (!out.gameVersionRange && out.detected === 'mod') {
    out.warnings.push({ code: 'catalog.warn.noDependency', params: {} })
  }

  return out
}

function fromAddon(manifest: AddonManifest): UploadAnalysis {
  const out = blank()

  out.detected = 'addon'
  out.title = manifest.name
  out.slug = normalizeSlug(manifest.id)
  out.summary = manifest.description
  out.version = manifest.version
  out.meta = addonMeta(manifest)

  return out
}

function fromSchematic(info: SchematicInfo): UploadAnalysis {
  const out = blank()

  out.detected = 'schematic'
  out.title = info.name
  out.slug = info.name ? normalizeSlug(info.name) : null
  out.loaders = [info.format]
  out.meta = {
    format: info.format,
    dataVersion: info.dataVersion,
    size: info.size,
    volume: info.volume,
    blockCount: info.blockCount,
    materials: info.materials,
    palette: info.palette,
    requiredMods: info.requiredMods,
  }

  if (info.requiredMods.length) {
    out.warnings.push({
      code: 'catalog.warn.moddedBlocks',
      params: { mods: info.requiredMods.join(', ') },
    })
  }
  if (info.unknown.length) {
    out.warnings.push({
      code: 'catalog.warn.unknownLegacyIds',
      params: { n: String(info.unknown.length) },
    })
  }

  return out
}

// Content decides what a file is, never the extension. A .zip holding a
// fabric.mod.json is a mod; a .nbt is only a schematic if it parses as one.
export async function analyzeUpload(
  body: Uint8Array,
  filename: string,
  sha512?: string,
  projectType?: ProjectType,
): Promise<UploadAnalysis> {
  const out = await read(body, filename, sha512, projectType)

  // A jar built without the gradle substitution carries the placeholder itself,
  // and a resourcepack has nowhere to put a version at all. The filename is the
  // fallback in both cases, and it is right far more often than a blank field.
  if (!out.version || out.version.includes('${')) {
    out.version = versionFromFilename(filename)
  }
  out.channel = channelFromVersion(out.version)

  return out
}

async function read(
  body: Uint8Array,
  filename: string,
  sha512?: string,
  projectType?: ProjectType,
): Promise<UploadAnalysis> {
  try {
    const manifest = readAddonManifest(openZip(body))
    if (manifest) return fromAddon(manifest)
  } catch (e) {
    if (e instanceof AddonManifestError) {
      const out = blank()
      out.warnings.push({ code: 'catalog.warn.badAddon', params: { reason: e.message } })
      return out
    }
  }

  const releases = releaseIds(await minecraftVersions().catch(() => []))

  try {
    return fromArchive(readArchiveInfo(body, projectType === 'shader'), releases)
  } catch {
    // not a readable archive, fall through to the schematic reader
  }

  try {
    const out = fromSchematic(parseSchematic(body))
    if (sha512) await attachPreview(out, body, sha512)
    return out
  } catch (e) {
    const out = blank()
    out.warnings.push({
      code: 'catalog.warn.unreadable',
      params: { filename, reason: (e as Error).message },
    })
    return out
  }
}

// The preview is built once, at upload, and parked in storage next to the file
// it came from. Viewing a schematic then costs a CDN hit and no parsing at all.
// The key is the source hash, so re-uploading the same build reuses it.
async function attachPreview(out: UploadAnalysis, body: Uint8Array, sha512: string) {
  try {
    const payload = voxelize(schematicGrid(body))
    const url = await storeDerived(
      previewKey(sha512), JSON.stringify(previewDocument(payload)), 'application/json')

    if (url) out.meta.preview = url
    out.meta.previewShown = payload.shown
    if (payload.truncated) {
      out.warnings.push({ code: 'catalog.warn.previewTruncated', params: {} })
    }
  } catch (e) {
    out.warnings.push({ code: 'catalog.warn.noPreview', params: { reason: (e as Error).message } })
  }
}
