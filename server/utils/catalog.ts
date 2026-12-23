
import { AUTHORSHIP_TERMS } from './catalog-licensing'
import { exec, one, q, usePool, type DbClient } from './db'
import { MODGRADE_MALWARE } from './modgrade-feed'
import { newId } from './ids'
import { dropStoredImage, forgetImage, keyFromUrl } from './images'
import { contentStorage } from './content-store'
import { r2Delete } from './r2'
import { previewKey } from './schematic-voxels'
import { isPublicId } from '../../shared/utils/ids'
import {
  ACTIVE_TYPES,
  PROJECT_CATALOG_TYPES,
  LISTED_STATUSES,
  MAX_FEATURED_CATEGORIES,
  OSI_LICENSES,
  VISIBILITY_STATUS,
  CATEGORY_GROUPS,
  applyVisibility,
  approvalAfter,
  categoriesFor,
  CROSS_LISTED_TYPES,
  crossListedLoaders,
  hasVersions,
  initialStatus,
  isActiveType,
  isEnvironment,
  isLauncherType,
  isLicense,
  isProjectStatus,
  isProjectType,
  isVersionChannel,
  isVisibility,
  licenseProblem,
  type LicenseProblem,
  type ProjectType,
} from '../../shared/utils/catalog-types'
import { normalizeSlug, slugProblem } from '../../shared/utils/catalog-slug'
import { cleanDisclosures, mergeAuthorEdit } from '../../shared/utils/disclosures'
import { cleanLinks, safeAssetUrl } from '../../shared/utils/links'

export interface ProjectRow {
  id: string
  slug: string
  type: ProjectType
  owner_id: string | null
  org_id: string | null
  title: string
  summary: string
  description: string
  status: string
  requested_status: string
  license: string | null
  license_url: string | null
  modgrade_review?: boolean
  icon: string | null
  categories: string[]
  featured_categories: string[]
  game_versions: string[]
  loaders: string[]
  environment: string[]
  links: Record<string, string>
  disclosures: DisclosureMap
  meta: Record<string, unknown>
  downloads: string | number
  follows: number
  created: string | number
  updated: string | number
  published: string | number | null
  approved: string | number | null
}

export interface VersionRow {
  id: string
  project_id: string
  number: string
  name: string
  changelog: string
  channel: string
  game_versions: string[]
  loaders: string[]
  meta: Record<string, unknown>
  downloads: string | number
  created: string | number
  held: boolean
  awaiting_scan: boolean
}

export interface FileRow {
  id: string
  version_id: string
  filename: string
  size: string | number
  sha1: string
  sha512: string
  is_primary: boolean
  is_server_pack?: boolean
  object_key: string
  malicious: boolean
  created: string | number
}

// Postgres hands BIGINT back as a string so nothing is silently truncated. The
// catalog never deals in numbers that large, and the API contract says number,
// so the conversion happens once, here, rather than in every handler.
export function num(value: string | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value)
}

const PROJECT_COLUMNS = `id, slug, type, owner_id, org_id, title, summary, description,
  status, requested_status, license, license_url, icon, banner, categories, featured_categories,
  game_versions, loaders, environment, links, disclosures, meta, downloads,
  follows, created, updated, published, approved, modgrade_review`

// The column list spans lines, so a join that needs it aliased cannot just glue
// a prefix onto a split on ", ".
export function projectColumns(alias: string): string {
  return PROJECT_COLUMNS.split(',').map(c => `${alias}.${c.trim()}`).join(', ')
}

const VERSION_COLUMNS = `id, project_id, number, name, changelog, channel,
  game_versions, loaders, meta, downloads, created, held, awaiting_scan`

const FILE_COLUMNS = `id, version_id, filename, size, sha1, sha512,
  is_primary, is_server_pack, object_key, malicious, created`

export async function projectBySlug(slug: string): Promise<ProjectRow | undefined> {
  // sql-safe: PROJECT_COLUMNS is a constant column list
  return await one<ProjectRow>(
    `SELECT ${PROJECT_COLUMNS} FROM project WHERE slug = $1 AND type = ANY($2)`, [slug, ACTIVE_TYPES])
}

// A caller may hold either a slug or an id, and both arrive on the same path.
// Ids are tried first; slugs shaped like one are refused at creation, so the two
// can never mean different projects.
export async function projectByIdOrSlug(key: string): Promise<ProjectRow | undefined> {
  if (isPublicId(key)) {
    // sql-safe: PROJECT_COLUMNS is a constant column list
    const found = await one<ProjectRow>(
      `SELECT ${PROJECT_COLUMNS} FROM project WHERE id = $1 AND type = ANY($2)`, [key, ACTIVE_TYPES])
    if (found) return found
  }
  return await projectBySlug(key)
}

export async function versionsOf(projectId: string | number, withHeld = false): Promise<VersionRow[]> {
  // sql-safe: VERSION_COLUMNS is a constant column list
  return await q<VersionRow>(
    `SELECT ${VERSION_COLUMNS} FROM version WHERE project_id = $1 AND ($2 OR NOT held)
     ORDER BY created DESC`, [projectId, withHeld])
}

export async function versionById(id: string | number, withHeld = false): Promise<VersionRow | undefined> {
  // sql-safe: VERSION_COLUMNS is a constant column list
  return await one<VersionRow>(
    `SELECT ${VERSION_COLUMNS} FROM version WHERE id = $1 AND ($2 OR NOT held)`, [id, withHeld])
}

export async function heldVersions(): Promise<Array<VersionRow & { title: string, slug: string, type: string }>> {
  // sql-safe: VERSION_COLUMNS is a constant column list
  return await q(
    `SELECT ${VERSION_COLUMNS.split(',').map(c => `v.${c.trim()}`).join(', ')}, p.title, p.slug, p.type
     FROM version v JOIN project p ON p.id = v.project_id
     WHERE v.held AND NOT v.awaiting_scan AND p.type = ANY($1)
     ORDER BY v.created`, [PROJECT_CATALOG_TYPES])
}

export async function releaseVersion(id: string | number) {
  const version = await versionById(id, true)
  if (!version) throw createError({ statusCode: 404, statusMessage: 'no such version' })
  const released = await one(
    `UPDATE version SET held = FALSE, awaiting_scan = FALSE, scan_held = NULL
     WHERE id = $1 AND NOT EXISTS (
       SELECT 1 FROM version_file WHERE version_id = $1 AND scan_findings @> $2::jsonb
     ) RETURNING id`,
    [id, JSON.stringify([{ code: MODGRADE_MALWARE }])],
  )
  if (!released) throw createError({ statusCode: 409, statusMessage: 'Publication blocked by the malware scanner' })
  await refreshProjectFacets(version.project_id)
}

export async function filesOf(versionId: string | number): Promise<FileRow[]> {
  // sql-safe: FILE_COLUMNS is a constant column list
  return await q<FileRow>(
    `SELECT ${FILE_COLUMNS} FROM version_file WHERE version_id = $1
     ORDER BY is_primary DESC, filename`, [versionId])
}

export async function filesForVersions(versionIds: Array<string | number>): Promise<FileRow[]> {
  if (!versionIds.length) return []
  // sql-safe: FILE_COLUMNS is a constant column list
  return await q<FileRow>(
    `SELECT ${FILE_COLUMNS} FROM version_file WHERE version_id = ANY($1)
     ORDER BY is_primary DESC, filename`, [versionIds])
}

export async function galleryOf(projectId: string | number) {
  return await q<{ id: string, url: string, title: string, ordering: number }>(
    `SELECT id, url, title, ordering FROM project_gallery
     WHERE project_id = $1 ORDER BY ordering, id`, [projectId])
}

// game_versions and loaders on the project are the union over its versions. They
// exist so a listing can filter without touching the version table, which means
// they have to be recomputed whenever a version changes — there is no trigger,
// because this repo has none anywhere.
export async function refreshProjectFacets(projectId: string | number, client?: DbClient) {
  await exec(
    `UPDATE project SET
       game_versions = COALESCE((
         SELECT array_agg(DISTINCT gv ORDER BY gv) FROM version v,
           LATERAL unnest(v.game_versions) AS gv WHERE v.project_id = $1 AND NOT v.held), '{}'),
       loaders = COALESCE((
         SELECT array_agg(DISTINCT l ORDER BY l) FROM version v,
           LATERAL unnest(v.loaders) AS l WHERE v.project_id = $1 AND NOT v.held), '{}'),
       updated = $2
     WHERE id = $1`,
    [projectId, Date.now()],
    client,
  )
}

export interface ProjectInput {
  slug?: unknown
  type?: unknown
  title?: unknown
  summary?: unknown
  description?: unknown
  status?: unknown
  license?: unknown
  licenseUrl?: unknown
  icon?: unknown
  categories?: unknown
  featuredCategories?: unknown
  links?: unknown
  disclosures?: unknown
  meta?: unknown
  orgId?: unknown
  visibility?: unknown
  environment?: unknown
  authorship?: unknown
  modgradeReview?: unknown
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function stringList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((v): v is string => typeof v === 'string')
    .map(v => v.trim()).filter(Boolean))].slice(0, max)
}

const LICENSE_MESSAGES: Record<LicenseProblem, string> = {
  'license-required': 'pick a license',
  'license-url-required': 'link the text of your license',
  'source-required': 'an open license needs a link to the source code on GitHub, GitLab or Codeberg',
}

export function requireLicense(input: { license?: unknown, licenseUrl?: unknown, links?: unknown }) {
  const links = input.links && typeof input.links === 'object' ? input.links as Record<string, unknown> : null
  const problem = licenseProblem({ license: input.license, licenseUrl: input.licenseUrl, links })
  if (problem) throw createError({ statusCode: 400, statusMessage: LICENSE_MESSAGES[problem] })
}

export async function createProject(input: ProjectInput, ownerId: string): Promise<ProjectRow> {
  if (input.type === 'cosmetic') throw createError({ statusCode: 400, statusMessage: 'Use the decoration publisher to validate the model and textures' })
  if (!isActiveType(input.type)) {
    throw createError({ statusCode: 400, statusMessage: 'unknown project type' })
  }

  const title = text(input.title, 160)
  if (!title) throw createError({ statusCode: 400, statusMessage: 'title is required' })

  const slug = normalizeSlug(text(input.slug, 80) || title)
  const problem = slugProblem(slug)
  if (problem) throw createError({ statusCode: 400, statusMessage: `slug ${problem}` })

  if (await projectBySlug(slug)) {
    throw createError({ statusCode: 409, statusMessage: 'slug is taken' })
  }

  // The claim is refused rather than defaulted. A project with no recorded
  // declaration is one nobody can be held to later, which is the whole point of
  // recording it.
  if (input.authorship !== AUTHORSHIP_TERMS && input.authorship !== true) {
    throw createError({
      statusCode: 400,
      statusMessage: 'the authorship declaration has to be accepted',
    })
  }

  const orgId = text(input.orgId, 64) || null
  const now = Date.now()

  // A project heading for other people starts as a draft its author still has
  // to submit; a private one is already where it is going.
  const visibility = isVisibility(input.visibility) ? input.visibility : 'public'
  const status = initialStatus(visibility)
  const requested = visibility === 'private' ? 'published' : VISIBILITY_STATUS[visibility]

  // sql-safe: PROJECT_COLUMNS is a constant column list
  const row = await one<ProjectRow>(
    `INSERT INTO project (id, slug, type, owner_id, org_id, title, summary, description,
                          status, requested_status, license, license_url, categories,
                          links, meta, authorship_by, authorship_at, authorship_terms,
                          created, updated, modgrade_review)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
             $16, $18, $17, $18, $18, $19)
     RETURNING ${PROJECT_COLUMNS}`,
    [
      newId(),
      slug, input.type, orgId ? null : ownerId, orgId, title,
      text(input.summary, 400), text(input.description, 100_000),
      status,
      requested,
      isLicense(input.license) ? input.license : null,
      text(input.licenseUrl, 500) || null,
      stringList(input.categories, 20),
      JSON.stringify(cleanLinks(input.links)),
      JSON.stringify(input.meta && typeof input.meta === 'object' ? input.meta : {}),
      ownerId,
      AUTHORSHIP_TERMS,
      now,
      input.modgradeReview === true,
    ],
  )

  return row!
}

export async function updateProject(id: string | number, input: ProjectInput): Promise<ProjectRow> {
  // sql-safe: PROJECT_COLUMNS is a constant column list
  const current = await one<ProjectRow>(
    `SELECT ${PROJECT_COLUMNS} FROM project WHERE id = $1`, [id])
  if (!current) throw createError({ statusCode: 404, statusMessage: 'no such project' })

  if (current.type === 'cosmetic') throw createError({ statusCode: 400, statusMessage: 'Use the decoration publisher' })

  let slug = current.slug
  if (typeof input.slug === 'string' && input.slug.trim()) {
    slug = normalizeSlug(input.slug)
    const problem = slugProblem(slug)
    if (problem) throw createError({ statusCode: 400, statusMessage: `slug ${problem}` })
    const taken = await projectBySlug(slug)
    if (taken && taken.id !== current.id) {
      throw createError({ statusCode: 409, statusMessage: 'slug is taken' })
    }
  }

  const orgId = input.orgId === undefined
    ? current.org_id
    : (text(input.orgId, 64) || null)
  const ownerId = orgId ? null : (current.owner_id ?? null)

  if (!orgId && !ownerId) {
    throw createError({ statusCode: 400, statusMessage: 'a project needs an owner' })
  }

  // A moderator sets the status directly; an author sets a visibility and the
  // rule decides what that means for a project in this state.
  const moved = isVisibility(input.visibility)
    ? applyVisibility(current.status, current.requested_status, input.visibility, current.approved !== null)
    : { status: current.status, requested: current.requested_status }

  const status = typeof input.status === 'string' ? input.status : moved.status
  if (!isProjectStatus(status)) {
    throw createError({ statusCode: 400, statusMessage: 'unknown status' })
  }

  const published = status === 'published' && !current.published ? Date.now() : current.published
  const approved = approvalAfter(status, current.approved === null ? null : Number(current.approved), Date.now())

  const categories = input.categories === undefined
    ? current.categories
    : stringList(input.categories, 20).filter(c => categoriesFor(current.type).includes(c))

  // Featured is a subset of what the project actually claims, so dropping a
  // category drops it from the front row too rather than leaving a stale one.
  const featured = (input.featuredCategories === undefined
    ? current.featured_categories
    : stringList(input.featuredCategories, MAX_FEATURED_CATEGORIES))
    .filter(c => categories.includes(c))
    .slice(0, MAX_FEATURED_CATEGORIES)

  // sql-safe: PROJECT_COLUMNS is a constant column list
  const row = await one<ProjectRow>(
    `UPDATE project SET slug = $2, title = $3, summary = $4, description = $5,
       status = $6, license = $7, license_url = $8, icon = $9, categories = $10,
       links = $11, disclosures = $12, meta = $13, published = $14, updated = $15,
       owner_id = $16, org_id = $17,
       environment = $18, requested_status = $19, featured_categories = $20, approved = $21,
       modgrade_review = COALESCE($22, modgrade_review)
     WHERE id = $1
     RETURNING ${PROJECT_COLUMNS}`,
    [
      id, slug,
      typeof input.title === 'string' ? text(input.title, 160) || current.title : current.title,
      typeof input.summary === 'string' ? text(input.summary, 400) : current.summary,
      typeof input.description === 'string' ? text(input.description, 100_000) : current.description,
      status,
      input.license === undefined
        ? current.license
        : (isLicense(input.license) ? input.license : null),
      input.licenseUrl === undefined ? current.license_url : (text(input.licenseUrl, 500) || null),
      input.icon === undefined ? current.icon : safeAssetUrl(input.icon),
      categories,
      JSON.stringify(input.links === undefined ? current.links : cleanLinks(input.links)),
      JSON.stringify(input.disclosures === undefined
        ? current.disclosures
        : mergeAuthorEdit(current.disclosures, cleanDisclosures(input.disclosures))),
      JSON.stringify(input.meta === undefined
        ? current.meta
        : (input.meta && typeof input.meta === 'object' ? input.meta : {})),
      published,
      Date.now(),
      ownerId,
      orgId,
      isLauncherType(current.type) || !hasVersions(current.type)
        ? []
        : input.environment === undefined
          ? current.environment
          : stringList(input.environment, 4).filter(isEnvironment),
      moved.requested,
      featured,
      approved,
      typeof input.modgradeReview === 'boolean' ? input.modgradeReview : null,
    ],
  )

  return row!
}

interface StoredFile {
  object_key: string
  sha512: string
}

export async function unusedFileKeys(files: StoredFile[], previews: boolean): Promise<string[]> {
  if (!files.length) return []
  const keys = [...new Set(files.map(f => f.object_key))].filter(key => !key.startsWith('cosmetics:'))
  const hashes = [...new Set(files.map(f => f.sha512))]
  const used = await q<StoredFile>(
    'SELECT object_key, sha512 FROM version_file WHERE object_key = ANY($1) OR sha512 = ANY($2)', [keys, hashes])
  const usedKeys = new Set(used.map(f => f.object_key))
  const usedHashes = new Set(used.map(f => f.sha512))
  return [
    ...keys.filter(key => !usedKeys.has(key)),
    ...(previews ? hashes.filter(hash => !usedHashes.has(hash)).map(previewKey) : []),
  ]
}

export async function removeObjects(keys: string[]) {
  for (const key of new Set(keys)) {
    const r2 = contentStorage(key)
    if (!r2) continue
    try {
      await r2Delete(r2, key)
      await forgetImage(key)
    }
    catch (e) {
      console.error('[catalog] could not delete', key, e)
    }
  }
}

// The old team goes with the old owner: they were let in by somebody who, it
// turns out, was not the author.
export async function transferProjectToUser(id: string, userId: string): Promise<void> {
  await exec('UPDATE project SET owner_id = $2, org_id = NULL, updated = $3 WHERE id = $1', [id, userId, Date.now()])
  await exec('DELETE FROM project_member WHERE project_id = $1', [id])
}

export async function deleteProject(id: string | number) {
  const project = await one<{ type: string, icon: string | null, banner: string | null }>(
    'SELECT type, icon, banner FROM project WHERE id = $1', [id])
  if (!project) return

  const files = await q<StoredFile>(
    `SELECT f.object_key, f.sha512 FROM version_file f
     JOIN version v ON v.id = f.version_id WHERE v.project_id = $1`, [id])
  const images = await q<{ object_key: string }>(
    `SELECT object_key FROM stored_image
     WHERE (context = 'project' AND subject_id = $1)
        OR (context = 'version' AND subject_id IN (SELECT id FROM version WHERE project_id = $1))`, [id])
  const gallery = await q<{ url: string }>('SELECT url FROM project_gallery WHERE project_id = $1', [id])

  await exec('DELETE FROM project WHERE id = $1', [id])
  await exec(`DELETE FROM cosmetic_blob b WHERE b.sha512 = ANY($1)
    AND NOT EXISTS (SELECT 1 FROM version_file f WHERE f.sha512 = b.sha512)`,
  [files.filter(f => f.object_key.startsWith('cosmetics:')).map(f => f.sha512)])

  const linked = [project.icon, project.banner, ...gallery.map(g => g.url)]
    .map(url => (url ? keyFromUrl(url) : null))
    .filter((key): key is string => Boolean(key?.startsWith('catalog/')))
  await removeObjects([
    ...await unusedFileKeys(files, project.type === 'schematic'),
    ...images.map(i => i.object_key),
    ...linked,
  ])
}

export interface VersionInput {
  number?: unknown
  name?: unknown
  changelog?: unknown
  channel?: unknown
  gameVersions?: unknown
  loaders?: unknown
  meta?: unknown
}

export async function createVersion(
  projectId: string | number,
  input: VersionInput,
  hold: 'review' | 'scan' | null = null,
  client?: DbClient,
): Promise<VersionRow> {
  const number = text(input.number, 60)
  if (!number) throw createError({ statusCode: 400, statusMessage: 'version number is required' })

  const channel = isVersionChannel(input.channel) ? input.channel : 'release'

  // sql-safe: VERSION_COLUMNS is a constant column list
  const row = await one<VersionRow>(
    `INSERT INTO version (id, project_id, number, name, changelog, channel,
                          game_versions, loaders, meta, created, held, awaiting_scan)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (project_id, number) DO NOTHING
     RETURNING ${VERSION_COLUMNS}`,
    [
      newId(), projectId, number, text(input.name, 160), text(input.changelog, 100_000), channel,
      stringList(input.gameVersions, 200), stringList(input.loaders, 20),
      JSON.stringify(input.meta && typeof input.meta === 'object' ? input.meta : {}),
      Date.now(),
      hold !== null,
      hold === 'scan',
    ],
    client,
  )

  if (!row) throw createError({ statusCode: 409, statusMessage: 'version number is taken' })
  await refreshProjectFacets(projectId, client)
  return row
}

export async function updateVersion(
  id: string,
  input: VersionInput,
): Promise<VersionRow> {
  const current = await versionById(id, true)
  if (!current) throw createError({ statusCode: 404, statusMessage: 'no such version' })

  const number = input.number === undefined ? current.number : text(input.number, 60)
  if (!number) throw createError({ statusCode: 400, statusMessage: 'version number is required' })

  if (number !== current.number) {
    const taken = await one<{ id: string }>(
      'SELECT id FROM version WHERE project_id = $1 AND number = $2 AND id <> $3',
      [current.project_id, number, id])
    if (taken) throw createError({ statusCode: 409, statusMessage: 'version number is taken' })
  }

  // sql-safe: VERSION_COLUMNS is a constant column list
  const row = await one<VersionRow>(
    `UPDATE version SET number = $2, name = $3, changelog = $4, channel = $5,
       game_versions = $6, loaders = $7, meta = $8
     WHERE id = $1
     RETURNING ${VERSION_COLUMNS}`,
    [
      id, number,
      input.name === undefined ? current.name : text(input.name, 160),
      input.changelog === undefined ? current.changelog : text(input.changelog, 100_000),
      isVersionChannel(input.channel) ? input.channel : current.channel,
      input.gameVersions === undefined
        ? current.game_versions
        : stringList(input.gameVersions, 200),
      input.loaders === undefined ? current.loaders : stringList(input.loaders, 20),
      JSON.stringify(input.meta === undefined
        ? current.meta
        : (input.meta && typeof input.meta === 'object' ? input.meta : {})),
    ],
  )

  await refreshProjectFacets(current.project_id)
  return row!
}

export async function deleteVersion(id: string | number) {
  const version = await versionById(id, true)
  if (!version) throw createError({ statusCode: 404, statusMessage: 'no such version' })
  const files = await q<StoredFile>('SELECT object_key, sha512 FROM version_file WHERE version_id = $1', [id])
  const project = await one<{ type: string }>('SELECT type FROM project WHERE id = $1', [version.project_id])
  await exec('DELETE FROM version WHERE id = $1', [id])
  await refreshProjectFacets(version.project_id)
  await removeObjects(await unusedFileKeys(files, project?.type === 'schematic'))
}

export interface FileInput {
  filename: string
  size: number
  sha1: string
  sha512: string
  key: string
  primary?: boolean
  serverPack?: boolean
}

// One file, one project. Launchers identify an unknown file by its hash, so a
// second project carrying the same bytes makes that answer ambiguous, and lets
// a copy of somebody's mod pose as a project of its own. The other project is
// not named: it may be one the uploader is not allowed to see.
//
// A rejected project lets its files go, so a copy turned away does not lock
// the real author out, unless the scan still holds the file against it.
// A removed one keeps them: moderation took it down, and the reason may be the file.
export async function refuseFileOfAnotherProject(projectId: string, sha512: string) {
  const other = await one<{ id: string }>(
    `SELECT f.id FROM version_file f
     JOIN version v ON v.id = f.version_id
     JOIN project p ON p.id = v.project_id
     WHERE f.sha512 = $1 AND v.project_id <> $2
       AND (p.status <> 'rejected' OR f.scan_verdict = 'flagged')
     LIMIT 1`, [sha512, projectId])
  if (other) {
    throw createError({ statusCode: 409, statusMessage: 'this exact file is already published in another project' })
  }
}

export async function attachFile(versionId: string | number, file: FileInput, client?: DbClient): Promise<FileRow> {
  // sql-safe: FILE_COLUMNS is a constant column list
  const row = await one<FileRow>(
    `INSERT INTO version_file (id, version_id, filename, size, sha1, sha512,
                               is_primary, object_key, created, is_server_pack)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10, FALSE))
     ON CONFLICT (version_id, filename) DO UPDATE SET
       size = EXCLUDED.size, sha1 = EXCLUDED.sha1, sha512 = EXCLUDED.sha512,
       is_primary = EXCLUDED.is_primary AND NOT COALESCE($10, version_file.is_server_pack),
       is_server_pack = COALESCE($10, version_file.is_server_pack), object_key = EXCLUDED.object_key,
       scan_verdict = CASE WHEN version_file.sha512 = EXCLUDED.sha512 THEN version_file.scan_verdict END,
       scan_findings = CASE WHEN version_file.sha512 = EXCLUDED.sha512 THEN version_file.scan_findings ELSE '[]'::jsonb END,
       scanned_at = CASE WHEN version_file.sha512 = EXCLUDED.sha512 THEN version_file.scanned_at END,
       malicious = version_file.sha512 = EXCLUDED.sha512 AND version_file.malicious
     RETURNING ${FILE_COLUMNS}`,
    [
      newId(), versionId, file.filename, file.size, file.sha1, file.sha512,
      file.serverPack ? false : file.primary ?? true, file.key, Date.now(), file.serverPack ?? null,
    ],
    client,
  )
  return row!
}

export interface ListQuery {
  ownerId?: string
  projectIds?: string[]
  type?: string
  /** Which project types the listing may hold at all. Defaults to every active one. */
  types?: readonly ProjectType[]
  statuses?: readonly string[]
  query?: string
  gameVersions?: string[]
  loaders?: string[]
  categories?: string[]
  environment?: string[]
  licenses?: string[]
  notLoaders?: string[]
  notCategories?: string[]
  anyCategories?: string[]
  dependsOn?: string[]
  openSource?: boolean
  notDisclosures?: string[]
  /** Filters only a server answers to. Languages and regions match any one of theirs. */
  languages?: string[]
  regions?: string[]
  notRegions?: string[]
  serverKinds?: string[]
  serverStatus?: string[]
  sort?: 'downloads' | 'updated' | 'created' | 'relevance' | 'players' | 'plays' | 'follows'
  direction?: 'asc' | 'desc'
  offset?: number
  limit?: number
  assigned?: { to: 'me' | 'others' | 'nobody', me: string }
}

export interface ListResult {
  hits: ProjectRow[]
  total: number
  offset: number
  limit: number
}

const SERVER_ONLINE = `EXISTS (SELECT 1 FROM server_status s
  WHERE s.project_id = project.id AND s.seen > 0 AND s.failures < 3)`

const SERVER_ORDER: Partial<Record<string, string>> = {
  follows: 'follows DESC, updated DESC',
  players: `(SELECT CASE WHEN s.seen > 0 AND s.failures < 3 THEN s.players ELSE -1 END
    FROM server_status s WHERE s.project_id = project.id) DESC NULLS LAST, follows DESC, updated DESC`,
  plays: `(SELECT SUM(m.downloads) FROM project_metric m WHERE m.project_id = project.id
    AND m.day > to_char(now() AT TIME ZONE 'UTC' - interval '14 days', 'YYYY-MM-DD')) DESC NULLS LAST, follows DESC, updated DESC`,
}

// One query shape for the admin panel, the site and the v2 API. Filters are
// built as parameter placeholders, never as spliced text.
export async function listProjects(input: ListQuery): Promise<ListResult> {
  const where: string[] = []
  const params: unknown[] = []

  const add = (clause: string, value: unknown) => {
    params.push(value)
    // sql-safe: only the placeholder number is substituted, never the value
    where.push(clause.replace('$?', `$${params.length}`))
  }

  if (input.ownerId) add('owner_id = $?', input.ownerId)
  if (input.projectIds) add('id = ANY($?)', input.projectIds)
  add('type = ANY($?)', input.types ?? ACTIVE_TYPES)

  // A project belongs to a listing either because that is its own type or
  // because it carries a loader belonging to that type, so a jar built for
  // Fabric and for Paper is found under both.
  if (input.type && isProjectType(input.type)) {
    params.push(input.type, CROSS_LISTED_TYPES, crossListedLoaders(input.type))
    where.push(`(type = $${params.length - 2} OR (type = ANY($${params.length - 1}) AND loaders && $${params.length}))`) // sql-safe: placeholder numbers only
  }
  // Absent means the listed set, never "everything" — a listing that forgets to
  // pass a status must not start showing drafts.
  add('status = ANY($?)', input.statuses ?? LISTED_STATUSES)
  if (input.gameVersions?.length) add('game_versions && $?', input.gameVersions)
  if (input.loaders?.length) add('loaders && $?', input.loaders)
  if (input.categories?.length) add('categories @> $?', input.categories)
  if (input.environment?.length) add('environment && $?', input.environment)
  if (input.licenses?.length) add('license = ANY($?)', input.licenses)
  if (input.notLoaders?.length) add('NOT (loaders && $?)', input.notLoaders)
  if (input.notCategories?.length) add('NOT (categories && $?)', input.notCategories)
  if (input.anyCategories?.length) {
    // Any of a heading, but every heading: "PvP or PvE" and "Survival mode".
    const headings = Object.values(CATEGORY_GROUPS[input.type as ProjectType] ?? {})
      .map(group => input.anyCategories!.filter(category => group.includes(category)))
      .filter(picked => picked.length)
    for (const picked of headings.length ? headings : [input.anyCategories]) add('categories && $?', picked)
  }
  if (input.languages?.length) add(`meta->'server'->'languages' ?| $?::text[]`, input.languages)
  if (input.regions?.length) add(`meta->'server'->>'region' = ANY($?)`, input.regions)
  if (input.notRegions?.length) add(`COALESCE(meta->'server'->>'region', '') <> ALL($?)`, input.notRegions)
  const kind = input.serverKinds?.length === 1 ? input.serverKinds[0] : ''
  if (kind === 'modpack') where.push(`meta->'server'->>'packVersion' IS NOT NULL`)
  if (kind === 'vanilla') where.push(`meta->'server'->>'packVersion' IS NULL`)
  const state = input.serverStatus?.length === 1 ? input.serverStatus[0] : ''
  if (state === 'online') where.push(SERVER_ONLINE)
  if (state === 'offline') where.push(`NOT ${SERVER_ONLINE}`) // sql-safe: a constant fragment
  if (input.openSource !== undefined) {
    add(input.openSource ? 'license = ANY($?)' : '(license IS NULL OR NOT (license = ANY($?)))', OSI_LICENSES)
  }
  if (input.notDisclosures?.length) add('NOT (disclosures ?| $?::text[])', input.notDisclosures)
  // Every named project has to be needed by some version, the way Modrinth
  // ANDs its "depends on" picks; a dependency can point at a project or at one
  // of its versions.
  for (const slug of input.dependsOn?.slice(0, 5) ?? []) {
    add(`EXISTS (
      SELECT 1 FROM version v
      JOIN version_dependency d ON d.version_id = v.id
      LEFT JOIN version dv ON dv.id = d.depends_on
      WHERE v.project_id = project.id
        AND NOT v.held
        AND COALESCE(d.project_id, dv.project_id) = (SELECT id FROM project WHERE slug = $?))`, slug)
  }
  if (input.assigned?.to === 'me') add('reviewer_id = $?', input.assigned.me)
  if (input.assigned?.to === 'others') add('reviewer_id IS NOT NULL AND reviewer_id <> $?', input.assigned.me)
  if (input.assigned?.to === 'nobody') where.push('reviewer_id IS NULL')

  const search = (input.query ?? '').trim()
  let searchParam = 0
  if (search) {
    add(`search @@ plainto_tsquery('simple', $?)`, search)
    searchParam = params.length
  }

  // sql-safe: every entry in `where` is a fragment this function wrote, carrying
  // only generated $n placeholders; the values live in `params`
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''

  // Relevance needs a query to rank against; without one it means nothing, so it
  // falls back rather than ordering everything by a constant zero.
  const oldestFirst = input.direction === 'asc'

  const order = input.sort === 'updated'
    ? (oldestFirst ? 'updated ASC' : 'updated DESC')
    : input.sort === 'created'
      ? (oldestFirst ? 'created ASC' : 'created DESC')
      : input.sort === 'relevance' && searchParam
        // sql-safe: searchParam is a placeholder number this function generated
        ? `ts_rank_cd(search, plainto_tsquery('simple', $${searchParam})) DESC, downloads DESC`
        : SERVER_ORDER[input.sort ?? ''] ?? 'downloads DESC, updated DESC'

  const limit = Math.min(Math.max(Number(input.limit) || 20, 1), 100)
  const offset = Math.max(Number(input.offset) || 0, 0)

  // sql-safe: `clause` is built from generated $n placeholders, values are in `params`
  const counted = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM project ${clause}`, params)

  params.push(limit, offset)
  // sql-safe: constant columns, `clause` is placeholders, `order` is one of three constants
  const hits = await q<ProjectRow>(
    `SELECT ${PROJECT_COLUMNS} FROM project ${clause}
     ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  )

  return { hits, total: counted?.n ?? 0, offset, limit }
}

export interface FacetGroup {
  value: string
  count: number
}

export interface Facets {
  gameVersions: FacetGroup[]
  loaders: FacetGroup[]
  categories: FacetGroup[]
  environment: FacetGroup[]
  licenses: FacetGroup[]
}

// Counts for the browse sidebar. Only values something published actually
// carries: a filter that returns nothing the moment it is clicked is worse than
// no filter, and the whole point of showing counts is to promise otherwise.
//
// computed per request off the live table. Materialise into a facet
// table on a timer once this stops being instant, which for Postgres is a long
// way past where this catalog will ever get.
export async function catalogFacets(type?: string): Promise<Facets> {
  const params: unknown[] = [LISTED_STATUSES, ACTIVE_TYPES]
  const scope = type ? 'AND p.type = ANY($2) AND (p.type = $3 OR (p.type = ANY($4) AND p.loaders && $5))' : 'AND p.type = ANY($2)'
  if (type) params.push(type, CROSS_LISTED_TYPES, isProjectType(type) ? crossListedLoaders(type) : [])

  const spread = async (column: string) => {
    // sql-safe: `column` and `scope` are constants chosen here, never request text
    return await q<FacetGroup>(
      `SELECT value, count(*)::int AS count
       FROM project p, LATERAL unnest(p.${column}) AS value
       WHERE p.status = ANY($1) ${scope}
       GROUP BY value ORDER BY count DESC, value`,
      params,
    )
  }

  // sql-safe: `scope` is a constant fragment chosen above, never request text
  const licenses = await q<FacetGroup>(
    `SELECT license AS value, count(*)::int AS count
     FROM project p
     WHERE p.status = ANY($1) AND license IS NOT NULL ${scope}
     GROUP BY license ORDER BY count DESC, license`,
    params,
  )

  return {
    gameVersions: await spread('game_versions'),
    loaders: await spread('loaders'),
    categories: await spread('categories'),
    environment: await spread('environment'),
    licenses,
  }
}

export async function followProject(userId: string, projectId: string) {
  const added = await exec(
    `WITH added AS (
       INSERT INTO project_follow (user_id, project_id, created) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING RETURNING project_id
     ) UPDATE project SET follows = follows + 1 WHERE id IN (SELECT project_id FROM added)`,
    [userId, projectId, Date.now()],
  )
  return added > 0
}

export async function unfollowProject(userId: string, projectId: string) {
  const removed = await exec(
    `WITH removed AS (
       DELETE FROM project_follow WHERE user_id = $1 AND project_id = $2 RETURNING project_id
     ) UPDATE project SET follows = GREATEST(follows - 1, 0) WHERE id IN (SELECT project_id FROM removed)`, [userId, projectId])
  return removed > 0
}

export async function isFollowing(userId: string, projectId: string): Promise<boolean> {
  const row = await one<{ user_id: string }>(
    'SELECT user_id FROM project_follow WHERE user_id = $1 AND project_id = $2',
    [userId, projectId])
  return Boolean(row)
}

export interface GalleryImage {
  id: string
  url: string
  title: string
  ordering: number
}

export async function addGalleryImage(
  id: string,
  projectId: string,
  url: string,
  ordering: number,
): Promise<GalleryImage> {
  const row = await one<GalleryImage>(
    `INSERT INTO project_gallery (id, project_id, url, ordering, created)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, url, title, ordering`,
    [id, projectId, url, ordering, Date.now()],
  )
  return row!
}

const GALLERY_PATCH = `UPDATE project_gallery
   SET title = COALESCE($2, title),
       ordering = COALESCE($3, ordering)
   WHERE id = $1
   RETURNING id, url, title, ordering`

export async function updateGalleryImage(id: string, patch: {
  title?: string
  ordering?: number
}): Promise<GalleryImage | undefined> {
  // sql-safe: GALLERY_PATCH is a constant statement with its own $n parameters
  return await one<GalleryImage>(GALLERY_PATCH, [id, patch.title ?? null, patch.ordering ?? null])
}

export async function removeGalleryImage(id: string) {
  // The row is what the page reads and the object is what costs money, so both
  // go. The object first: a leftover object is a wasted byte, a leftover row
  // pointing at nothing is a broken image on a page.
  const row = await one<{ url: string }>(
    'SELECT url FROM project_gallery WHERE id = $1', [id])

  await exec('DELETE FROM project_gallery WHERE id = $1', [id])

  if (row?.url) await dropStoredImage(row.url)
}

export async function projectsByIds(ids: string[]): Promise<Map<string, ProjectRow>> {
  if (!ids.length) return new Map()
  // sql-safe: PROJECT_COLUMNS is a constant column list
  const rows = await q<ProjectRow>(
    `SELECT ${PROJECT_COLUMNS} FROM project WHERE id = ANY($1) AND type = ANY($2)`, [ids, ACTIVE_TYPES])
  return new Map(rows.map(row => [row.id, row]))
}

export async function ownedProjects(userId: string, orgIds: string[]): Promise<ProjectRow[]> {
  // sql-safe: PROJECT_COLUMNS is a constant column list
  return await q<ProjectRow>(
    `SELECT ${PROJECT_COLUMNS} FROM project
     WHERE (owner_id = $1 OR ($2::text[] <> '{}' AND org_id = ANY($2))) AND type = ANY($3)
     ORDER BY updated DESC`,
    [userId, orgIds, ACTIVE_TYPES],
  )
}

export interface QueueCounts {
  pending: number
  rejected: number
  draft: number
}

export async function queueCounts(): Promise<QueueCounts> {
  const rows = await q<{ status: string, n: number }>(
    `SELECT status, count(*)::int AS n FROM project
     WHERE status = ANY($1) AND type = ANY($2) GROUP BY status`,
    [['pending', 'rejected', 'draft'], PROJECT_CATALOG_TYPES],
  )

  const by = new Map(rows.map(row => [row.status, row.n]))
  return {
    pending: by.get('pending') ?? 0,
    rejected: by.get('rejected') ?? 0,
    draft: by.get('draft') ?? 0,
  }
}

/** How many versions each of these projects has. One query, not one per row. */
export async function versionCounts(ids: string[]): Promise<Record<string, number>> {
  if (!ids.length) return {}

  const rows = await q<{ project_id: string, n: number }>(
    `SELECT project_id, count(*)::int AS n FROM version
     WHERE project_id = ANY($1) GROUP BY project_id`, [ids])

  return Object.fromEntries(rows.map(row => [row.project_id, row.n]))
}

/** Files in each project that a scan is unhappy about, or has not seen yet. */
export async function flaggedCounts(ids: string[]): Promise<Record<string, number>> {
  if (!ids.length) return {}

  const rows = await q<{ project_id: string, n: number }>(
    `SELECT v.project_id, count(*)::int AS n
     FROM version_file f
     JOIN version v ON v.id = f.version_id
     WHERE v.project_id = ANY($1)
       AND (f.scan_verdict IS NULL OR f.scan_verdict <> 'clean')
     GROUP BY v.project_id`, [ids])

  return Object.fromEntries(rows.map(row => [row.project_id, row.n]))
}

/** Who has each of these submissions open, when anybody does. */
export async function reviewersOf(
  ids: string[],
): Promise<Record<string, { id: string, username: string | null, at: number } | null>> {
  if (!ids.length) return {}

  const rows = await q<{ id: string, reviewer_id: string, username: string | null, reviewer_at: string }>(
    `SELECT p.id, p.reviewer_id, u.username, p.reviewer_at
     FROM project p JOIN "user" u ON u.id = p.reviewer_id
     WHERE p.id = ANY($1) AND p.reviewer_id IS NOT NULL`, [ids])

  return Object.fromEntries(rows.map(row => [
    row.id,
    { id: row.reviewer_id, username: row.username, at: Number(row.reviewer_at) },
  ]))
}
