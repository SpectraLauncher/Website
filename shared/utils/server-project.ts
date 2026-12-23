// What a project of type `server` says about the server it points at. Kept in
// project.meta.server; the game versions go to the project's own column, so the
// version filter finds servers the same way it finds everything else.
export interface ServerInfo {
  address: string
  bedrock: string | null
  region: ServerRegion | null
  languages: string[]
  /** The version a player should join with. Null when a modpack decides it. */
  recommended: string | null
  /** Id of the modpack version the server runs. */
  packVersion: string | null
}

export interface ServerStatus {
  online: boolean
  players: number
  max: number
  version: string
  motd: string
  checked: number
}

export interface ServerPack {
  versionId: string
  number: string
  slug: string
  title: string
  icon: string | null
  gameVersions: string[]
  loaders: string[]
  fileId: string | null
}

export type PublicServer = ServerInfo & {
  status: ServerStatus | null
  pack: ServerPack | null
  /** How many people joined through the launcher in the last two weeks. */
  plays: number
}

export const SERVER_PORT = 25565
export const BEDROCK_PORT = 19132
export const MAX_SERVER_LANGUAGES = 10

// Offered in the form and the filter; the names come from Intl.DisplayNames.
export const SERVER_LANGUAGES = [
  'en', 'es', 'pt', 'fr', 'de', 'it', 'nl', 'ru', 'uk', 'pl', 'cs', 'sk', 'hu', 'ro', 'bg', 'hr', 'sr', 'el',
  'tr', 'ar', 'he', 'hi', 'bn', 'ur', 'zh', 'ja', 'ko', 'th', 'vi', 'id', 'ms', 'tl', 'sv', 'no', 'da', 'fi',
  'lt', 'lv', 'et', 'af', 'am', 'az', 'be', 'bs', 'ca', 'eo', 'eu', 'fa', 'ga', 'gl', 'hy', 'is', 'ka', 'kk',
  'km', 'kn', 'lo', 'mk', 'ml', 'mn', 'mr', 'my', 'ne', 'pa', 'si', 'sl', 'sq', 'sw', 'ta', 'te', 'uz', 'yo',
  'zu',
] as const

// Where the machine stands, which decides the delay. To add one: a code here and
// a catalog.server.regions.<code> string per locale.
export const SERVER_REGIONS = [
  'us_east', 'us_west', 'europe', 'asia', 'australia', 'south_america', 'middle_east', 'russia',
] as const
export type ServerRegion = typeof SERVER_REGIONS[number]

const LABEL = /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/

/** Splits `host`, `host:port` or `[ipv6]:port`; null when it is not an address a game can open. */
export function parseServerAddress(value: unknown): { host: string, port: number | null } | null {
  if (typeof value !== 'string') return null
  const match = /^(?:\[([0-9a-f:.]+)\]|([^:\s/@]+))(?::(\d{1,5}))?$/.exec(value.trim().toLowerCase())
  if (!match) return null

  const port = match[3] === undefined ? null : Number(match[3])
  if (port !== null && (port < 1 || port > 65535)) return null
  if (match[1]) return { host: match[1], port }

  const host = match[2]!.replace(/\.$/, '')
  const labels = host.split('.')
  if (host.length > 253 || labels.length < 2 || !labels.every(label => LABEL.test(label))) return null
  return { host, port }
}

const cleanAddress = (value: unknown) => (parseServerAddress(value) ? String(value).trim().toLowerCase() : null)

export type ServerProblem = 'address' | 'bedrock' | 'region' | 'recommended'

export function cleanServer(input: Record<string, unknown>): ServerInfo | ServerProblem {
  const address = cleanAddress(input.address)
  if (!address) return 'address'

  const bedrock = input.bedrock ? cleanAddress(input.bedrock) : null
  if (input.bedrock && !bedrock) return 'bedrock'

  const region = SERVER_REGIONS.find(code => code === input.region) ?? null
  if (input.region && !region) return 'region'

  const languages = Array.isArray(input.languages)
    ? SERVER_LANGUAGES.filter(code => (input.languages as unknown[]).includes(code)).slice(0, MAX_SERVER_LANGUAGES)
    : []
  const packVersion = typeof input.packVersion === 'string' && input.packVersion ? input.packVersion : null
  const recommended = !packVersion && typeof input.recommended === 'string' && input.recommended ? input.recommended : null

  return { address, bedrock, region, languages, recommended, packVersion }
}

/** What still stands between a server and the review queue. */
export function serverProblem(server: Partial<ServerInfo> | null | undefined): ServerProblem | null {
  if (!parseServerAddress(server?.address)) return 'address'
  if (!server?.region) return 'region'
  if (!server.packVersion && !server.recommended) return 'recommended'
  return null
}
