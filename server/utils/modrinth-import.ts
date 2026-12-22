import { CATEGORIES, DEPENDENCY_KINDS, isActiveType, isLicense, projectPath, type ProjectType } from '../../shared/utils/catalog-types'
import { slugProblem } from '../../shared/utils/catalog-slug'
import { ORG_PERMISSIONS } from '../../shared/utils/org-permissions'
import { CLAIM_REASON } from '../../shared/utils/reports'
import { requireHeadroom } from './account-limits'
import { addGalleryImage, createProject, projectByIdOrSlug, projectBySlug, type ProjectInput } from './catalog'
import { analyzeUpload, type UploadAnalysis } from './catalog-analyze'
import { saveProjectImage } from './catalog-images'
import { addToCollection, createCollection, MAX_PROJECTS } from './collections'
import { AUTHORSHIP_TERMS } from './catalog-licensing'
import { exec, one, q } from './db'
import { MAX_CONTENT_BYTES, storeContent } from './content-store'
import { newId } from './ids'
import { idsQuery, importTypeOf, modrinthDownload, modrinthGet, type ModrinthCollection, type ModrinthOrganization, type ModrinthProject, type ModrinthVersion } from './modrinth-api'
import { orgStanding } from './organization'
import { publishVersion, type PublishedFile } from './publish-version'
import { enqueue } from './queue'
import { createReport, recordClaimCheck } from './reports'

interface TeamMember { team_id?: string, user: { id: string }, is_owner?: boolean, accepted?: boolean }
export type WithTeam = ModrinthProject & { team: string }

/** Only the owner of a project, or an owner of the organization holding it, may bring it over. */
export function ownsProject(project: WithTeam, me: string, teams: Map<string, TeamMember[]>, orgs: ModrinthOrganization[]): boolean {
  if (teams.get(project.team)?.some(member => member.user.id === me && member.is_owner)) return true
  const org = project.organization ? orgs.find(entry => entry.id === project.organization) : null
  return Boolean(org?.members.some(member => member.user.id === me && member.is_owner))
}

/** Asked of Modrinth each time, never taken from the caller: owning it there is what makes it theirs here. */
export async function ownedOnModrinth(project: WithTeam, token: string): Promise<boolean> {
  const me = await modrinthGet<{ id: string }>('/v2/user', token)
  const [team] = await modrinthGet<TeamMember[][]>(`/v3/teams?ids=${idsQuery([project.team])}`, token) ?? []
  const org = project.organization ? await modrinthGet<ModrinthOrganization>(`/v3/organization/${project.organization}`, token) : null
  return Boolean(me && ownsProject(project, me.id, new Map([[project.team, team ?? []]]), org ? [org] : []))
}

export async function importableFor(token: string) {
  const me = await modrinthGet<{ id: string, username: string }>('/v2/user', token)
  if (!me) throw createError({ statusCode: 409, statusMessage: 'connect your Modrinth account again' })

  const [all, collections] = await Promise.all([
    modrinthGet<{ projects: { id: string }[], organizations: Record<string, ModrinthOrganization> }>(`/v3/user/${me.id}/all-projects`, token),
    modrinthGet<ModrinthCollection[]>(`/v3/user/${me.id}/collections`, token),
  ])
  // Labrinth sends the organizations keyed by id, not as a list.
  const orgs = Object.values(all?.organizations ?? {})
  const ids = (all?.projects ?? []).map(project => project.id)
  const projects = ids.length ? await modrinthGet<WithTeam[]>(`/v2/projects?ids=${idsQuery(ids)}`, token) ?? [] : []
  const teamIds = [...new Set(projects.map(project => project.team))]
  const teamList = teamIds.length ? await modrinthGet<TeamMember[][]>(`/v3/teams?ids=${idsQuery(teamIds)}`, token) ?? [] : []
  // Labrinth answers in no particular order, so each list is matched by the team it names.
  const teams = new Map(teamList.map((members, index) => [members[0]?.team_id ?? teamIds[index]!, members]))

  const linked = await linksFor([...projects.map(p => p.id), ...orgs.map(o => o.id), ...(collections ?? []).map(c => c.id)])

  return {
    account: { id: me.id, username: me.username },
    projects: projects.map((project) => {
      const type = importTypeOf(project)
      return {
        id: project.id,
        slug: project.slug,
        title: project.title,
        summary: project.description,
        icon: project.icon_url,
        status: project.status,
        organization: project.organization ?? null,
        versions: project.versions.length,
        type,
        owned: ownsProject(project, me.id, teams, orgs),
        supported: Boolean(type && isActiveType(type)),
        local: linked.get(project.id) ?? null,
      }
    }),
    organizations: orgs.map(org => ({
      id: org.id,
      slug: org.slug,
      name: org.name,
      icon: org.icon_url,
      owned: org.members.some(member => member.user.id === me.id && member.is_owner),
      local: linked.get(org.id) ?? null,
    })),
    collections: (collections ?? []).map(collection => ({
      id: collection.id,
      name: collection.name,
      icon: collection.icon_url,
      projects: collection.projects.length,
      local: linked.get(collection.id) ?? null,
    })),
  }
}

/** Where each already imported Modrinth id lives here. */
export async function linksFor(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map()
  const rows = await q<{ modrinth_id: string, type: string | null, slug: string | null, org_slug: string | null, collection_id: string | null }>(
    `SELECT l.modrinth_id, p.type, p.slug, o.slug AS org_slug, l.collection_id
     FROM modrinth_link l
     LEFT JOIN project p ON p.id = l.project_id
     LEFT JOIN organization o ON o.id = l.org_id
     WHERE l.modrinth_id = ANY($1)`, [ids])
  return new Map(rows.map(row => [row.modrinth_id,
    row.slug ? projectPath(row.type as never, row.slug) : row.org_slug ? `/org/${row.org_slug}` : `/collection/${row.collection_id}`]))
}

export type ProjectImport =
  | { id: string, status: 'imported' | 'linked' | 'already', path: string }
  | { id: string, status: 'claimed', path: string }
  | { id: string, status: 'refused', reason: string }

const LINKS = { source: 'source_url', issues: 'issues_url', wiki: 'wiki_url', discord: 'discord_url' } as const

export function projectInput(project: ModrinthProject, type: ProjectType, orgId: string | null): ProjectInput {
  const links: Record<string, string> = {}
  for (const [ours, theirs] of Object.entries(LINKS)) if (project[theirs]) links[ours] = project[theirs]!
  const license = isLicense(project.license.id) ? project.license.id
    : project.license.id === 'LicenseRef-All-Rights-Reserved' ? 'ARR'
      : 'other'
  return {
    type,
    title: project.title,
    slug: project.slug,
    summary: project.description,
    description: project.body,
    license,
    licenseUrl: license === 'other' ? project.license.url ?? `https://modrinth.com/project/${project.slug}` : undefined,
    links,
    categories: [...project.categories, ...project.additional_categories ?? []].filter(category => CATEGORIES[type]?.includes(category)),
    visibility: project.status === 'private' ? 'private' : project.status === 'unlisted' ? 'unlisted' : 'public',
    orgId: orgId ?? undefined,
    authorship: AUTHORSHIP_TERMS,
  }
}

async function freeSlug(wanted: string): Promise<string> {
  for (const slug of [wanted, ...Array.from({ length: 8 }, (_, i) => `${wanted}-${i + 2}`)]) {
    if (!slugProblem(slug) && !await projectBySlug(slug)) return slug
  }
  return `${wanted}-${newId().slice(0, 6).toLowerCase()}`
}

/**
 * One Modrinth project brought over, or the reason it was not. The versions are
 * left to importVersions(), which is slow and runs after the answer is sent.
 */
export async function importProject(user: { id: string }, token: string, modrinthId: string): Promise<{ result: ProjectImport, versions?: ModrinthVersion[], projectId?: string }> {
  const project = await modrinthGet<WithTeam>(`/v2/project/${encodeURIComponent(modrinthId)}`, token)
  if (!project) return { result: { id: modrinthId, status: 'refused', reason: 'not found on Modrinth' } }

  const linked = (await linksFor([project.id])).get(project.id)
  if (linked) return { result: { id: project.id, status: 'already', path: linked } }

  if (!await ownedOnModrinth(project, token)) {
    return { result: { id: project.id, status: 'refused', reason: 'only the owner on Modrinth can import it' } }
  }

  const type = importTypeOf(project)
  if (!type || !isActiveType(type)) return { result: { id: project.id, status: 'refused', reason: 'this type is not open on Spectra yet' } }

  const versions = await modrinthGet<ModrinthVersion[]>(`/v2/project/${project.id}/version`, token) ?? []
  const copy = await copyOf(versions.flatMap(version => version.files.map(file => file.hashes.sha512)))
  if (copy) {
    if (copy.owner_id === user.id) {
      await link(project.id, { project: copy.id }, user.id)
      return { result: { id: project.id, status: 'linked', path: projectPath(copy.type as ProjectType, copy.slug) } }
    }
    const report = await createReport({
      reason: CLAIM_REASON,
      itemType: 'project',
      itemId: copy.id,
      reporterId: user.id,
      body: `Signed in with the Modrinth account that owns ${project.title}, and imported it from there. The same files are already published here.`,
      claimUrl: `https://modrinth.com/project/${project.slug}`,
    }).catch(() => null)
    if (report) await recordClaimCheck(report.id, true)
    return { result: { id: project.id, status: 'claimed', path: projectPath(copy.type as ProjectType, copy.slug) } }
  }

  const linkedOrg = project.organization ? await one<{ org_id: string }>('SELECT org_id FROM modrinth_link WHERE modrinth_id = $1 AND org_id IS NOT NULL', [project.organization]) : null
  const standing = linkedOrg ? await orgStanding(linkedOrg.org_id, user) : null
  const orgLink = standing && standing.mask & ORG_PERMISSIONS.add_project ? linkedOrg : null
  if (!orgLink) await requireHeadroom(user.id, 'projects')
  const created = await createProject({ ...projectInput(project, type, orgLink?.org_id ?? null), slug: await freeSlug(project.slug) }, user.id)
  await link(project.id, { project: created.id }, user.id)
  await importImages(created.id, project)

  return { result: { id: project.id, status: 'imported', path: projectPath(type, created.slug) }, versions, projectId: created.id }
}

async function copyOf(hashes: string[]) {
  if (!hashes.length) return null
  return await one<{ id: string, slug: string, type: string, owner_id: string | null }>(
    `SELECT p.id, p.slug, p.type, p.owner_id FROM version_file f
     JOIN version v ON v.id = f.version_id JOIN project p ON p.id = v.project_id
     WHERE f.sha512 = ANY($1) AND p.status <> 'removed' LIMIT 1`, [hashes]) ?? null
}

export async function link(modrinthId: string, to: { project?: string, org?: string, collection?: string }, userId: string) {
  await exec(`INSERT INTO modrinth_link (modrinth_id, project_id, org_id, collection_id, imported_by, created)
    VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (modrinth_id) DO NOTHING`,
  [modrinthId, to.project ?? null, to.org ?? null, to.collection ?? null, userId, Date.now()])
}

// Pictures are the nice part of an import, not the point of it: one that fails leaves the project without it.
export async function importImages(projectId: string, project: ModrinthProject, only = { icon: true, gallery: true }) {
  try {
    if (only.icon && project.icon_url) {
      const icon = await saveProjectImage(await modrinthDownload(project.icon_url, 4 * 1024 * 1024), {
        key: `catalog/icons/${projectId}.webp`, size: 256, animated: true, maxBytes: 4 * 1024 * 1024, context: 'project', subjectId: projectId,
      })
      await exec('UPDATE project SET icon = $2 WHERE id = $1', [projectId, icon])
    }
  }
  catch (error) { console.warn('[modrinth import] icon', projectId, error) }

  const gallery = only.gallery ? [...project.gallery].sort((a, b) => a.ordering - b.ordering).slice(0, 20) : []
  for (const [position, image] of gallery.entries()) {
    try {
      const id = newId()
      const url = await saveProjectImage(await modrinthDownload(image.url, 8 * 1024 * 1024), {
        key: `catalog/gallery/${projectId}/${id}.webp`, size: 1280, fit: 'inside', animated: true, maxBytes: 8 * 1024 * 1024, context: 'project', subjectId: projectId,
      })
      await addGalleryImage(id, projectId, url, position)
    }
    catch (error) { console.warn('[modrinth import] gallery', projectId, error) }
  }
}

export const DEFAULT_IMPORTED_VERSIONS = 20

/** The versions to bring over, oldest first so the newest ends up on top here as well. */
export function chooseVersions(versions: ModrinthVersion[], all: boolean): ModrinthVersion[] {
  const newest = [...versions].sort((a, b) => Date.parse(b.date_published) - Date.parse(a.date_published))
  return (all ? newest : newest.slice(0, DEFAULT_IMPORTED_VERSIONS)).reverse()
}

/** One job per version, oldest first: a restart loses nothing, and a slow file holds up only itself. */
export async function queueVersions(projectId: string, userId: string, versions: ModrinthVersion[], all: boolean) {
  const start = Date.now()
  for (const [index, version] of chooseVersions(versions, all).entries()) {
    await enqueue('modrinth-version', { projectId, userId, version }, start + index)
  }
}

/**
 * Every file is downloaded, checked against the hash Modrinth published and sent
 * through the same path an upload takes, scan included. The file is trusted for
 * what it can say about itself; Modrinth's fields only fill what it cannot.
 */
export async function importVersion(projectId: string, userId: string, remote: ModrinthVersion) {
  const project = await projectByIdOrSlug(projectId)
  if (!project) return
  // A retried job must not make the same version twice.
  if (await one('SELECT 1 FROM version WHERE project_id = $1 AND number = $2', [project.id, remote.version_number])) return
  await requireHeadroom(project.id, 'versionsPerProject', project.owner_id ?? userId)

  const files: PublishedFile[] = []
  let analysis: UploadAnalysis | null = null
  for (const file of [...remote.files].sort((a, b) => Number(b.primary) - Number(a.primary))) {
    if (file.size > MAX_CONTENT_BYTES) continue
    const body = await modrinthDownload(file.url, MAX_CONTENT_BYTES)
    const stored = await storeContent(body, file.filename)
    if (stored.sha512 !== file.hashes.sha512) throw new Error(`${file.filename} does not match the hash Modrinth published`)
    analysis ??= await analyzeUpload(body, stored.filename, stored.sha512, project.type)
    files.push({ ...stored, primary: files.length === 0 })
  }
  if (!files.length) return

  const { version } = await publishVersion(project, userId, {
    number: remote.version_number,
    name: remote.name,
    changelog: remote.changelog ?? '',
    channel: remote.version_type,
    gameVersions: analysis?.gameVersions.length ? analysis.gameVersions : remote.game_versions,
    loaders: analysis?.loaders.length ? analysis.loaders : remote.loaders,
    meta: analysis?.meta ?? {},
  }, files)
  await addModrinthDependencies(version.id, remote.dependencies)
  await exec('INSERT INTO modrinth_version (version_id, modrinth_id, created) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
    [version.id, remote.id, Date.now()])
}

async function addModrinthDependencies(versionId: string, dependencies: ModrinthVersion['dependencies']) {
  const wanted = dependencies.filter(dep => dep.project_id && (DEPENDENCY_KINDS as readonly string[]).includes(dep.dependency_type))
  if (!wanted.length) return
  const local = new Map((await q<{ modrinth_id: string, project_id: string }>(
    'SELECT modrinth_id, project_id FROM modrinth_link WHERE modrinth_id = ANY($1) AND project_id IS NOT NULL',
    [wanted.map(dep => dep.project_id!)])).map(row => [row.modrinth_id, row.project_id]))
  for (const dep of wanted) {
    const here = local.get(dep.project_id!)
    await exec(`INSERT INTO version_dependency (id, version_id, kind, project_id, external) VALUES ($1, $2, $3, $4, $5)`,
      [newId(), versionId, dep.dependency_type, here ?? null, here ? null : JSON.stringify({ source: 'modrinth', projectId: dep.project_id, ...(dep.version_id ? { versionId: dep.version_id } : {}) })])
  }
}

export type CollectionImport =
  | { id: string, status: 'imported' | 'already', path: string, local: number, external: number }
  | { id: string, status: 'already', path: string }
  | { id: string, status: 'refused', reason: string }

const COLLECTION_VISIBILITY: Record<string, 'listed' | 'unlisted' | 'private'> = { listed: 'listed', unlisted: 'unlisted' }

/**
 * A collection is mostly other people's projects, which are not ours to copy.
 * Those stay pointers to Modrinth and turn into the local project the moment
 * somebody imports it; collectionProjects() reads them through modrinth_link.
 */
export async function importCollection(user: { id: string }, token: string, modrinthId: string): Promise<CollectionImport> {
  const collection = await modrinthGet<ModrinthCollection & { user: string }>(`/v3/collection/${encodeURIComponent(modrinthId)}`, token)
  if (!collection) return { id: modrinthId, status: 'refused', reason: 'not found on Modrinth' }
  const linked = (await linksFor([collection.id])).get(collection.id)
  if (linked) return { id: collection.id, status: 'already', path: linked }

  const me = await modrinthGet<{ id: string }>('/v2/user', token)
  if (!me || collection.user !== me.id) return { id: collection.id, status: 'refused', reason: 'only its owner can import it' }

  const created = await createCollection(user.id, {
    title: collection.name,
    summary: collection.description ?? '',
    visibility: COLLECTION_VISIBILITY[collection.status] ?? 'private',
  })
  await link(collection.id, { collection: created.id }, user.id)

  const ids = collection.projects.slice(0, MAX_PROJECTS)
  const projects = ids.length ? await modrinthGet<ModrinthProject[]>(`/v2/projects?ids=${idsQuery(ids)}`, token) ?? [] : []
  const here = new Map((await q<{ modrinth_id: string, project_id: string }>(
    'SELECT modrinth_id, project_id FROM modrinth_link WHERE modrinth_id = ANY($1) AND project_id IS NOT NULL', [ids]))
    .map(row => [row.modrinth_id, row.project_id]))

  let local = 0
  const now = Date.now()
  for (const project of projects) {
    const projectId = here.get(project.id)
    if (projectId) {
      await addToCollection(created.id, projectId)
      local++
      continue
    }
    await exec(`INSERT INTO collection_external (collection_id, modrinth_id, slug, title, summary, icon, added)
      VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
    [created.id, project.id, project.slug, project.title.slice(0, 160), project.description.slice(0, 400), project.icon_url, now])
  }
  return { id: collection.id, status: 'imported', path: `/collection/${created.id}`, local, external: projects.length - local }
}
