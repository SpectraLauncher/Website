import { readContent, publicContentUrl } from './content-store'
import type { PackFile } from './mod-manifest'
import { openZip, unsafeEntryName, ZipError, type Zip } from './zip'

// Hosts a modpack may send the launcher to for its files, the same set Modrinth
// accepts, plus our own storage. Every file a pack lists is downloaded onto the
// player's machine, so an open list would let a pack fetch anything from
// anywhere.
//
// To add one: its exact hostname, e.g. 'media.forgecdn.net'. No wildcards; a
// subdomain is a different host.
export const MRPACK_DOWNLOAD_HOSTS = [
  'cdn.modrinth.com',
  'github.com',
  'raw.githubusercontent.com',
  'gitlab.com',
]

const ENVIRONMENTS = ['required', 'optional', 'unsupported']
const MAX_PROBLEMS = 5

function ownHost(): string | null {
  const url = publicContentUrl('x')
  try {
    return url ? new URL(url).hostname : null
  }
  catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * What is wrong with a modrinth.index.json, in words an author can act on.
 * Empty means the index may be published.
 */
export function mrpackProblems(index: unknown, hasOverrides: boolean, hosts: readonly string[] = MRPACK_DOWNLOAD_HOSTS): string[] {
  const problems: string[] = []
  const say = (problem: string) => {
    if (problems.length < MAX_PROBLEMS) problems.push(problem)
  }

  if (!isRecord(index)) return ['modrinth.index.json is not an object']
  if (index.formatVersion !== 1) say('formatVersion must be 1')
  if (index.game !== 'minecraft') say('game must be "minecraft"')
  if (!isRecord(index.dependencies) || typeof index.dependencies.minecraft !== 'string') {
    say('dependencies must name a minecraft version')
  }

  const files = index.files ?? []
  if (!Array.isArray(files)) return [...problems, 'files must be a list']
  if (!files.length && !hasOverrides) say('the pack has no files and no overrides')

  const paths = new Set<string>()
  for (const [i, file] of files.entries()) {
    if (!isRecord(file)) {
      say(`file ${i + 1} is not an object`)
      continue
    }

    const path = file.path
    const name = typeof path === 'string' ? path : `file ${i + 1}`
    if (typeof path !== 'string' || unsafeEntryName(path) || path.split('/').some(part => part === '' || part === '.')) {
      say(`${name}: the path must stay inside the instance folder`)
    }
    else if (paths.has(path)) {
      say(`${name}: listed twice`)
    }
    else {
      paths.add(path)
    }

    const hashes = isRecord(file.hashes) ? file.hashes : {}
    if (typeof hashes.sha1 !== 'string' || !/^[0-9a-f]{40}$/i.test(hashes.sha1)) say(`${name}: needs a sha1 hash`)
    if (typeof hashes.sha512 !== 'string' || !/^[0-9a-f]{128}$/i.test(hashes.sha512)) say(`${name}: needs a sha512 hash`)

    if (!Number.isSafeInteger(file.fileSize) || (file.fileSize as number) < 0) say(`${name}: fileSize must be a whole number of bytes`)

    const downloads = file.downloads
    if (!Array.isArray(downloads) || !downloads.length) {
      say(`${name}: needs at least one download address`)
    }
    else {
      for (const url of downloads) {
        const host = downloadHost(url)
        if (host === null) say(`${name}: ${String(url)} is not a plain https address`)
        else if (!hosts.includes(host)) say(`${name}: downloads from ${host}, which packs may not use`)
      }
    }

    if (file.env !== undefined) {
      const env = isRecord(file.env) ? file.env : null
      if (!env || [env.client, env.server].some(side => side !== undefined && !ENVIRONMENTS.includes(side as string))) {
        say(`${name}: env sides must be required, optional or unsupported`)
      }
    }
  }

  return problems
}

// The address has to be written the way a URL parser writes it back, so the
// host we checked is the host the launcher will actually reach. Credentials and
// odd ports are refused for the same reason.
function downloadHost(value: unknown): string | null {
  if (typeof value !== 'string') return null
  let url: URL
  try {
    url = new URL(value)
  }
  catch {
    return null
  }
  if (url.protocol !== 'https:' || url.href !== value || url.username || url.password || url.port) return null
  return url.hostname
}

/**
 * The files a stored modpack lists, read from the pack itself and checked.
 * Null when the file is not a modpack at all.
 */
export async function readModpackFile(key: string): Promise<PackFile[] | null> {
  const body = await readContent(key)
  if (!body) throw createError({ statusCode: 409, statusMessage: 'upload the file again' })

  let zip
  try {
    zip = openZip(body)
  }
  catch (e) {
    if (e instanceof ZipError) return null
    throw e
  }
  return readPackIndex(zip)
}

function readPackIndex(zip: Zip): PackFile[] | null {
  if (!zip.has('modrinth.index.json')) return null

  let index: unknown
  try {
    index = zip.readJson('modrinth.index.json')
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'modrinth.index.json is not valid JSON' })
  }

  const own = ownHost()
  const hasOverrides = zip.entries.some(entry => /^(?:client-|server-)?overrides\//.test(entry.name))
  const problems = mrpackProblems(index, hasOverrides, own ? [...MRPACK_DOWNLOAD_HOSTS, own] : MRPACK_DOWNLOAD_HOSTS)
  if (problems.length) {
    throw createError({ statusCode: 400, statusMessage: `modpack index: ${problems.join('; ')}` })
  }

  return ((index as { files?: Array<Record<string, any>> }).files ?? []).map(file => ({
    path: file.path,
    size: file.fileSize,
    hashes: { sha1: file.hashes.sha1.toLowerCase(), sha512: file.hashes.sha512.toLowerCase() },
    downloads: file.downloads,
    env: file.env ?? null,
  }))
}

export function serverPackDependencies(body: Uint8Array, filename: string): PackFile[] {
  if (!/\.(?:zip|mrpack)$/i.test(filename)) {
    throw createError({ statusCode: 400, statusMessage: 'A server pack must be a .zip or .mrpack file' })
  }
  let zip: Zip
  try { zip = openZip(body) }
  catch { throw createError({ statusCode: 400, statusMessage: 'The server pack is not a readable archive' }) }
  if (!zip.entries.some(entry => !entry.name.endsWith('/')) || zip.entries.some(entry => unsafeEntryName(entry.name))) {
    throw createError({ statusCode: 400, statusMessage: 'The server pack is empty or contains an unsafe path' })
  }
  const dependencies = readPackIndex(zip)
  if (dependencies === null && /\.mrpack$/i.test(filename)) {
    throw createError({ statusCode: 400, statusMessage: 'The server .mrpack needs a Modrinth index' })
  }
  return dependencies ?? []
}

export interface PackEntry {
  path: string
  size: number
  /** Fetched by the launcher from a download address, or carried in the pack. */
  source: 'download' | 'override'
  side: 'client' | 'server' | null
}

const OVERRIDES = /^(client-|server-)?overrides\/(.+)$/

/** Every file a modpack puts into the instance folder, the downloads first. */
export function modpackEntries(body: Uint8Array): PackEntry[] | null {
  let zip
  try {
    zip = openZip(body)
  }
  catch (e) {
    if (e instanceof ZipError) return null
    throw e
  }
  if (!zip.has('modrinth.index.json')) return null

  let index: { files?: unknown }
  try {
    index = zip.readJson<{ files?: unknown }>('modrinth.index.json') ?? {}
  }
  catch {
    return null
  }

  const out: PackEntry[] = []
  for (const file of Array.isArray(index.files) ? index.files : []) {
    if (!isRecord(file) || typeof file.path !== 'string' || unsafeEntryName(file.path)) continue
    out.push({ path: file.path, size: Number(file.fileSize) || 0, source: 'download', side: null })
  }
  for (const entry of zip.entries) {
    const match = OVERRIDES.exec(entry.name)
    if (!match || entry.name.endsWith('/') || unsafeEntryName(match[2]!)) continue
    out.push({
      path: match[2]!,
      size: entry.uncompressedSize,
      source: 'override',
      side: match[1] === 'client-' ? 'client' : match[1] === 'server-' ? 'server' : null,
    })
  }
  return out
}
