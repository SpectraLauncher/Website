import type { H3Event } from 'h3'
import type { ProjectType } from '../../shared/utils/catalog-types'
import { one } from './db'

// Modrinth asks every client to name itself; a generic agent can be rate limited harder.
export const MODRINTH_USER_AGENT = 'MakotoPD/spectra-web (usespectra.app)'
export const MODRINTH_API = 'https://api.modrinth.com'
const API = MODRINTH_API

export interface ModrinthProject {
  id: string
  slug: string
  title: string
  description: string
  body: string
  project_type: string
  status: string
  categories: string[]
  additional_categories?: string[]
  loaders: string[]
  game_versions: string[]
  license: { id: string, name?: string, url?: string | null }
  icon_url: string | null
  organization?: string | null
  issues_url?: string | null
  source_url?: string | null
  wiki_url?: string | null
  discord_url?: string | null
  gallery: { url: string, featured: boolean, title?: string | null, description?: string | null, ordering: number }[]
  versions: string[]
}

export interface ModrinthVersion {
  id: string
  name: string
  version_number: string
  changelog: string | null
  version_type: 'release' | 'beta' | 'alpha'
  loaders: string[]
  game_versions: string[]
  date_published: string
  dependencies: { version_id: string | null, project_id: string | null, file_name: string | null, dependency_type: string }[]
  files: { url: string, filename: string, primary: boolean, size: number, hashes: { sha1: string, sha512: string } }[]
}

export interface ModrinthOrganization {
  id: string
  slug: string
  name: string
  description: string
  icon_url: string | null
  members: { user: { id: string, username: string }, role: string, is_owner?: boolean, accepted?: boolean }[]
}

export interface ModrinthCollection {
  id: string
  name: string
  description: string | null
  icon_url: string | null
  status: string
  projects: string[]
}

export async function modrinthGet<T>(path: string, token?: string): Promise<T | null> {
  const response = await fetch(`${API}${path}`, {
    headers: { 'user-agent': MODRINTH_USER_AGENT, ...(token ? { authorization: token } : {}) },
    signal: AbortSignal.timeout(20_000),
  })
  if (response.status === 404) return null
  if (response.status === 401) throw createError({ statusCode: 409, statusMessage: 'connect your Modrinth account again' })
  if (!response.ok) throw createError({ statusCode: 502, statusMessage: `Modrinth answered ${response.status}` })
  return await response.json() as T
}

export async function modrinthToken(event: H3Event, userId: string): Promise<string> {
  // better-auth picks the account by its own id, not by provider, and rejects any other body.
  const account = await one<{ id: string }>(`SELECT id FROM account WHERE "userId" = $1 AND "providerId" = 'modrinth'`, [userId])
  if (!account) throw createError({ statusCode: 409, statusMessage: 'connect your Modrinth account first' })
  const result = await useAuth().api.getAccessToken({ body: { accountId: account.id }, headers: event.headers })
    .catch((error: unknown) => {
      console.error('[modrinth] access token', error)
      return null
    }) as { accessToken?: string } | null
  if (!result?.accessToken) throw createError({ statusCode: 409, statusMessage: 'connect your Modrinth account again' })
  return result.accessToken
}

// Modrinth files plugins and data packs under "mod" and tells them apart by loader.
// To recognise another platform, add its loader to the list it belongs to.
const PLUGIN_LOADERS = ['bukkit', 'spigot', 'paper', 'purpur', 'folia', 'sponge', 'velocity', 'bungeecord', 'waterfall']
const TYPES: Record<string, ProjectType> = { mod: 'mod', modpack: 'modpack', resourcepack: 'resourcepack', shader: 'shader', datapack: 'datapack', plugin: 'plugin' }

export function importTypeOf(project: Pick<ModrinthProject, 'project_type' | 'loaders'>): ProjectType | null {
  if (project.project_type === 'mod' && project.loaders.length) {
    if (project.loaders.every(loader => PLUGIN_LOADERS.includes(loader))) return 'plugin'
    if (project.loaders.every(loader => loader === 'datapack')) return 'datapack'
  }
  return TYPES[project.project_type] ?? null
}

/** The order Modrinth's API takes a list of ids in: a JSON array in the query string. */
export const idsQuery = (ids: string[]) => encodeURIComponent(JSON.stringify(ids))

const CDN_HOSTS = ['cdn.modrinth.com']

/** Bytes from Modrinth's CDN, and from nowhere else: the URL comes from their API, not from us. */
export async function modrinthDownload(url: string, maxBytes: number): Promise<Uint8Array> {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' || !CDN_HOSTS.includes(parsed.hostname)) {
    throw createError({ statusCode: 400, statusMessage: 'not a Modrinth file' })
  }
  const response = await fetch(parsed, { headers: { 'user-agent': MODRINTH_USER_AGENT }, redirect: 'error', signal: AbortSignal.timeout(120_000) })
  if (!response.ok) throw createError({ statusCode: 502, statusMessage: `Modrinth's CDN answered ${response.status}` })
  if (Number(response.headers.get('content-length')) > maxBytes) throw createError({ statusCode: 413, statusMessage: 'file too large' })
  const body = new Uint8Array(await response.arrayBuffer())
  if (body.length > maxBytes) throw createError({ statusCode: 413, statusMessage: 'file too large' })
  return body
}
