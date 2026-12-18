import { projectPath, type ProjectType } from '../../shared/utils/catalog-types'
import { galleryOf, updateProject, type ProjectInput, type ProjectRow } from './catalog'
import { one } from './db'
import { modrinthGet } from './modrinth-api'
import { importableFor, importImages, link, ownedOnModrinth, projectInput, type WithTeam } from './modrinth-import'

export const MATCH_FIELDS = ['summary', 'description', 'icon', 'gallery', 'links', 'categories', 'license'] as const
export type MatchField = typeof MATCH_FIELDS[number]

/** "Better Foliage!" and "better-foliage" are the same project to a person, so they are to this. */
export const sameName = (a: string, b: string) => {
  const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  return plain(a) !== '' && plain(a) === plain(b)
}

/**
 * What Modrinth can fill in without overwriting anything the author already
 * wrote here: only empty fields, and links only under names not yet used.
 */
export function missingFrom(local: ProjectRow, remote: WithTeam, galleryImages: number): { fields: MatchField[], patch: ProjectInput } {
  const theirs = projectInput(remote, local.type as ProjectType, local.org_id)
  const fields: MatchField[] = []
  const patch: ProjectInput = {}

  if (!local.summary.trim() && theirs.summary) { fields.push('summary'); patch.summary = theirs.summary }
  if (!local.description.trim() && theirs.description) { fields.push('description'); patch.description = theirs.description }
  if (!local.icon && remote.icon_url) fields.push('icon')
  if (!galleryImages && remote.gallery.length) fields.push('gallery')

  const links = theirs.links as Record<string, string>
  const added = Object.keys(links).filter(key => !local.links[key])
  if (added.length) { fields.push('links'); patch.links = { ...links, ...local.links } }

  const categories = theirs.categories as string[]
  if (!local.categories.length && categories.length) { fields.push('categories'); patch.categories = categories }
  if (!local.license) { fields.push('license'); patch.license = theirs.license; patch.licenseUrl = theirs.licenseUrl }

  return { fields, patch }
}

async function linkedProject(projectId: string) {
  return await one('SELECT 1 FROM modrinth_link WHERE project_id = $1', [projectId])
}

/** The author's own Modrinth project that looks like this one, if there is exactly one. */
export async function findMatch(project: ProjectRow, token: string) {
  if (await linkedProject(project.id)) return null
  const { projects } = await importableFor(token)
  const candidates = projects.filter(remote => remote.owned && !remote.local && remote.type === project.type
    && (sameName(remote.title, project.title) || remote.slug === project.slug))
  if (candidates.length !== 1) return null

  const remote = await modrinthGet<WithTeam>(`/v2/project/${candidates[0]!.id}`, token)
  if (!remote) return null
  const { fields } = missingFrom(project, remote, (await galleryOf(project.id)).length)
  return { id: remote.id, slug: remote.slug, title: remote.title, icon: remote.icon_url, url: `https://modrinth.com/project/${remote.slug}`, fills: fields }
}

export async function linkExisting(project: ProjectRow, userId: string, token: string, modrinthId: string) {
  if (await linkedProject(project.id)) throw createError({ statusCode: 409, statusMessage: 'this project is already linked to Modrinth' })
  const remote = await modrinthGet<WithTeam>(`/v2/project/${encodeURIComponent(modrinthId)}`, token)
  if (!remote) throw createError({ statusCode: 404, statusMessage: 'not found on Modrinth' })
  if (await one('SELECT 1 FROM modrinth_link WHERE modrinth_id = $1', [remote.id])) {
    throw createError({ statusCode: 409, statusMessage: 'that Modrinth project is already linked here' })
  }
  if (!await ownedOnModrinth(remote, token)) throw createError({ statusCode: 403, statusMessage: 'only the owner on Modrinth can link it' })

  const { fields, patch } = missingFrom(project, remote, (await galleryOf(project.id)).length)
  await link(remote.id, { project: project.id }, userId)
  const updated = Object.keys(patch).length ? await updateProject(project.id, patch) : project
  await importImages(project.id, remote, { icon: fields.includes('icon'), gallery: fields.includes('gallery') })
  return { filled: fields, path: projectPath(updated.type, updated.slug) }
}
