import { cleanModId, type ModSide, type ModSideHit, type ModSideRow } from '../../shared/utils/mod-sides'
import { listProjects, projectByIdOrSlug } from './catalog'
import { q } from './db'
import { readArchiveInfo } from './mod-manifest'
import { modrinthDownload, modrinthGet, type ModrinthProject, type ModrinthVersion } from './modrinth-api'

export interface FoundMod {
  name: string
  ids: string[]
  modrinth: string | null
}

export const MOD_SIDES_PER_PAGE = 20
const MAX_JAR = 64 * 1024 * 1024
const LOADERS = ['fabric', 'quilt', 'forge', 'neoforge']

export async function listModSides(): Promise<ModSideRow[]> {
  const rows = await q<{ mod_id: string, name: string, side: ModSide, modrinth_id: string | null, updated: string }>(
    'SELECT mod_id, name, side, modrinth_id, updated FROM mod_side ORDER BY LOWER(name), mod_id',
  )
  return rows.map(row => ({ id: row.mod_id, name: row.name, side: row.side, modrinth: row.modrinth_id, updated: Number(row.updated) }))
}

/**
 * The ids a Modrinth mod goes by. A launcher knows a file by the id inside it, and the same
 * mod can have another one on each loader (sodium-extra on Fabric, sodium_extra on NeoForge).
 */
export async function modrinthModIds(project: string): Promise<FoundMod | null> {
  const found = await modrinthGet<ModrinthProject>(`/v2/project/${encodeURIComponent(project)}`)
  if (!found) return null
  const versions = await modrinthGet<ModrinthVersion[]>(`/v2/project/${encodeURIComponent(found.id)}/version?include_changelog=false`) ?? []

  const files = new Map<string, ModrinthVersion['files'][number]>()
  for (const loader of LOADERS) {
    const version = versions.find(one => one.loaders.includes(loader))
    const file = version?.files.find(one => one.primary) ?? version?.files[0]
    if (file?.filename.endsWith('.jar')) files.set(file.hashes.sha512, file)
  }

  const ids = await Promise.all([...files.values()].map(file => modrinthDownload(file.url, MAX_JAR)
    .then(body => cleanModId(readArchiveInfo(body).modId))
    .catch((error) => {
      console.error('[mod-sides] could not read', file.filename, error)
      return null
    })))
  return { name: found.title, modrinth: found.id, ids: [...new Set(ids.filter(id => id !== null))] }
}

async function spectraIds(projects: string[]): Promise<Map<string, string[]>> {
  const rows = await q<{ project_id: string, mod_id: string }>(
    `SELECT DISTINCT project_id, meta->>'modId' AS mod_id FROM version
     WHERE project_id = ANY($1) AND NOT held AND meta->>'modId' IS NOT NULL`, [projects])
  const ids = new Map<string, string[]>()
  for (const row of rows) {
    const id = cleanModId(row.mod_id)
    if (id) ids.set(row.project_id, [...new Set([...ids.get(row.project_id) ?? [], id])])
  }
  return ids
}

export async function spectraModIds(project: string): Promise<FoundMod | null> {
  const found = await projectByIdOrSlug(project)
  if (!found) return null
  return { name: found.title, modrinth: null, ids: (await spectraIds([found.id])).get(found.id) ?? [] }
}

interface ModrinthHit {
  project_id: string
  title: string
  icon_url: string | null
  client_side: string
  server_side: string
}

export async function modrinthMods(query: string, page: number): Promise<{ hits: ModSideHit[], total: number }> {
  const search = new URLSearchParams({
    query,
    index: query ? 'relevance' : 'downloads',
    limit: String(MOD_SIDES_PER_PAGE),
    offset: String((page - 1) * MOD_SIDES_PER_PAGE),
    facets: JSON.stringify([['project_type:mod'], LOADERS.map(loader => `categories:${loader}`)]),
  })
  const found = await modrinthGet<{ hits: ModrinthHit[], total_hits: number }>(`/v2/search?${search}`)
  return {
    total: found?.total_hits ?? 0,
    hits: (found?.hits ?? []).map(hit => ({
      project: hit.project_id, name: hit.title, icon: hit.icon_url, client: hit.client_side, server: hit.server_side, ids: [],
    })),
  }
}

export async function spectraMods(query: string, page: number): Promise<{ hits: ModSideHit[], total: number }> {
  const { hits, total } = await listProjects({
    type: 'mod', query, sort: query ? 'relevance' : 'downloads', limit: MOD_SIDES_PER_PAGE, offset: (page - 1) * MOD_SIDES_PER_PAGE,
  })
  const ids = await spectraIds(hits.map(hit => hit.id))
  const runs = (on: string[], side: string) => !on.length ? 'unknown' : on.includes(side) ? 'supported' : 'unsupported'
  return {
    total,
    hits: hits.map(hit => ({
      project: hit.id, name: hit.title, icon: hit.icon, client: runs(hit.environment ?? [], 'client'), server: runs(hit.environment ?? [], 'server'), ids: ids.get(hit.id) ?? [],
    })),
  }
}
