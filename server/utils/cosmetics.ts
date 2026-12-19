import { createHash, randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { isAdmin } from '../../shared/utils/staff-roles'
import { BUILTIN_DECORATIONS, wearableIds, type Decoration } from '../../shared/utils/decorations'
import { decorationLook, readDecorationSettings, type DecorationLook } from '../../shared/utils/decoration-options'
import { one, q, exec } from './db'
import { optionalUser } from './auth'
import { rateLimit, clientIp } from './rateLimit'
import { listDecorations } from './decoration-catalog'
import { ownedItemsSql } from './decoration-shop'

/**
 * Protocol 2 games draw any published decoration from its bundle, which they fetch
 * by hash. A game that does not ask for it speaks protocol 1 and knows only the
 * decorations its mod bundles, so it is told about nothing else.
 */
export const COSMETICS_PROTOCOL = 2
export const BUILTIN_COSMETIC_IDS = BUILTIN_DECORATIONS.map(item => item.id)
export const COSMETIC_SESSION_MS = 24 * 60 * 60 * 1000
export const COSMETIC_PRESENCE_MS = 90_000
const COSMETIC_ID = /^[A-Za-z0-9_]{1,64}$/
const BUNDLE_HASH = /^\/api\/catalog\/decorations\/files\/([a-f0-9]{128})\/bundle\.spectra-cosmetic$/

const missing = () => createError({ statusCode: 404, statusMessage: 'not found' })

export function cosmeticsArePublic(): boolean {
  const flag = useRuntimeConfig().cosmeticsPublic
  return flag === true || flag === 'true'
}

export function cosmeticUuid(input: unknown): string {
  if (typeof input !== 'string' || !/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(input)) {
    throw createError({ statusCode: 400, statusMessage: 'invalid player UUID' })
  }
  const value = input.replaceAll('-', '').toLowerCase()
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`
}

/** What a game says it wears: ids only, never paths or addresses. Whether they exist is decided later. */
export function cosmeticWear(input: unknown): string[] {
  if (!Array.isArray(input) || input.length > 16 || input.some(id => typeof id !== 'string' || !COSMETIC_ID.test(id))) {
    throw createError({ statusCode: 400, statusMessage: 'unknown cosmetic' })
  }
  return [...new Set(input as string[])]
}

export function cosmeticPlayers(input: unknown): string[] {
  if (!Array.isArray(input) || input.length > 128) {
    throw createError({ statusCode: 400, statusMessage: 'at most 128 player UUIDs' })
  }
  return [...new Set(input.map(cosmeticUuid))]
}

export function cosmeticTokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

let catalog: { at: number, items: Promise<Decoration[]> } | undefined
/** Published decorations, read again at most every 30 seconds: every game asks every few seconds. */
export function gameCatalog(): Promise<Decoration[]> {
  if (!catalog || Date.now() - catalog.at > 30_000) {
    const items = listDecorations()
    catalog = { at: Date.now(), items }
    items.catch(() => { catalog = undefined })
  }
  return catalog.items
}
export function forgetGameCatalog() { catalog = undefined }

/**
 * What can be drawn of a wear list: published decorations the wearer may wear (free
 * ones, or paid ones its account owns), and for protocol 1 only the bundled ones.
 */
export function servedWear(wear: readonly string[], items: Decoration[], protocol: number, owned: readonly string[] = []): string[] {
  return wearableIds(wear, items, owned).filter(id => protocol >= 2 || BUILTIN_COSMETIC_IDS.includes(id)).slice(0, 16)
}

export type GameLook = DecorationLook & { height?: number, cape?: string }

/**
 * How to draw the options a player chose in their website wardrobe, for what they
 * wear in game. A Minecraft profile takes them from the Spectra account of its
 * newest live session. Decorations left as authored are omitted. Protocol 1 games
 * refuse a look with options they do not know, so they get no height or cape.
 */
export function cosmeticLooks(wear: readonly string[], saved: unknown, items: Decoration[], protocol = 1): Record<string, GameLook> {
  const options = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, unknown> : {}
  const looks: Record<string, GameLook> = {}
  for (const id of wear) {
    const item = items.find(entry => entry.id === id)
    if (!item) continue
    const look: GameLook = decorationLook(item, options[id])
    if (protocol < 2 && (item.builtinId || item.id) === 'wisp' && look.tints) {
      look.colors = [{ layer: 'glow', from: '#89dfe6', to: look.tints[0]! }]
      delete look.tints
    }
    if (protocol >= 2) {
      const chosen = readDecorationSettings(item, options[id])
      if (chosen.height) look.height = chosen.height
      if (chosen.cape) look.cape = chosen.cape
    }
    if (Object.keys(look).length) looks[id] = look
  }
  return looks
}

/** The bundle each worn decoration is drawn from; a game fetches one it lacks from models/{sha512}. */
export function cosmeticModels(ids: Iterable<string>, items: Decoration[]) {
  const models: Record<string, { sha512: string, slot: string }> = {}
  for (const id of ids) {
    const item = items.find(entry => entry.id === id)
    const sha512 = item?.assetUrl?.match(BUNDLE_HASH)?.[1]
    if (item && sha512) models[id] = { sha512, slot: item.slot }
  }
  return models
}

// sql-safe: ownedItemsSql gets a constant column name
const OWNER_WARDROBE = `LEFT JOIN LATERAL (
    SELECT s.owner_id, w.wear, w.settings, ARRAY(${ownedItemsSql('s.owner_id')}) AS owned
    FROM cosmetic_session s LEFT JOIN cosmetic_wardrobe w ON w.user_id = s.owner_id
    WHERE s.uuid = p.uuid AND s.expires > $2 ORDER BY s.expires DESC LIMIT 1
  ) owner ON TRUE`

/** The signed-in account's looks, so the launcher can preview what the game will draw. */
export async function accountCosmeticLooks(event: H3Event) {
  const user = await optionalUser(event)
  if (!user || (user as { banned?: boolean }).banned || (!cosmeticsArePublic() && !isAdmin(user))) throw missing()
  rateLimit(event, { key: `cosmetics-looks:${user.id}`, limit: 60, windowMs: 60_000 })
  const [wardrobe, items] = await Promise.all([
    one<{ settings: unknown }>('SELECT settings FROM cosmetic_wardrobe WHERE user_id = $1', [user.id]),
    gameCatalog(),
  ])
  setResponseHeader(event, 'cache-control', 'no-store')
  return { protocol: COSMETICS_PROTOCOL, looks: cosmeticLooks(items.map(item => item.id), wardrobe?.settings, items, COSMETICS_PROTOCOL) }
}

export async function createCosmeticSession(event: H3Event, read: () => Promise<unknown>) {
  const publicAccess = cosmeticsArePublic()
  // A signed-in launcher links the profile to its account, so the game wears that account's website wardrobe.
  const signedIn = await optionalUser(event)
  const user = (signedIn as { banned?: boolean } | null)?.banned ? null : signedIn
  if (!publicAccess && !isAdmin(user)) throw missing()
  rateLimit(event, { key: `cosmetics-session:${clientIp(event)}`, limit: 20, windowMs: 60_000 })
  const { minecraftToken, wear } = (await read() ?? {}) as { minecraftToken?: unknown, wear?: unknown }
  const selected = cosmeticWear(wear ?? [])
  if (typeof minecraftToken !== 'string' || minecraftToken.length < 16 || minecraftToken.length > 8192) {
    throw createError({ statusCode: 400, statusMessage: 'missing Minecraft session' })
  }
  let uuid: string
  try {
    const profile = await $fetch<{ id: string }>('https://api.minecraftservices.com/minecraft/profile', {
      headers: { authorization: `Bearer ${minecraftToken}` }, timeout: 8000, retry: 0,
    })
    uuid = cosmeticUuid(profile.id)
  } catch {
    throw createError({ statusCode: 422, statusMessage: 'Minecraft did not accept that session' })
  }
  const items = await gameCatalog()
  // Only an unlinked game's own list is kept, and only the bundled decorations: a launch
  // never writes the website wardrobe, so an outdated launcher cannot undo a newer outfit.
  const bundled = servedWear(selected, items, 1)
  const token = randomBytes(32).toString('base64url')
  const expires = Date.now() + COSMETIC_SESSION_MS
  await exec(`INSERT INTO cosmetic_profile(uuid, wear) VALUES ($1, $2::text[])
    ON CONFLICT (uuid) DO UPDATE SET wear = EXCLUDED.wear`, [uuid, bundled])
  await exec('DELETE FROM cosmetic_session WHERE expires <= $1', [Date.now()])
  await exec(`DELETE FROM cosmetic_session WHERE token_hash IN (
    SELECT token_hash FROM cosmetic_session WHERE uuid = $1 ORDER BY expires DESC OFFSET 7
  )`, [uuid])
  await exec('INSERT INTO cosmetic_session(token_hash, uuid, expires, owner_id) VALUES ($1, $2, $3, $4)',
    [cosmeticTokenHash(token), uuid, expires, user?.id ?? null])
  const wardrobe = user ? await one<{ settings: unknown }>('SELECT settings FROM cosmetic_wardrobe WHERE user_id = $1', [user.id]) : undefined
  setResponseHeader(event, 'cache-control', 'no-store')
  return { protocol: 1, uuid, token, expires, looks: cosmeticLooks(bundled, wardrobe?.settings, items) }
}

/** The live scoped game session a request's bearer token stands for; 404 before anything else is read. */
async function gameSession(event: H3Event) {
  const authorization = getHeader(event, 'authorization') ?? ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!/^[\w-]{43}$/.test(token)) throw missing()
  rateLimit(event, { key: `cosmetics-read:${clientIp(event)}`, limit: 1800, windowMs: 60_000 })
  const session = await one<{ uuid: string, role: string | null, banned: boolean | null }>(
    `SELECT s.uuid, u.role, u.banned FROM cosmetic_session s LEFT JOIN "user" u ON u.id = s.owner_id
     WHERE s.token_hash = $1 AND s.expires > $2`,
    [cosmeticTokenHash(token), Date.now()])
  if (!session || (!cosmeticsArePublic() && (!isAdmin(session) || session.banned))) throw missing()
  return session
}

export async function updateCosmeticState(event: H3Event, read: () => Promise<unknown>) {
  const session = await gameSession(event)
  rateLimit(event, { key: `cosmetics-state:${session.uuid}`, limit: 90, windowMs: 60_000 })
  const body = (await read() ?? {}) as { wear?: unknown, players?: unknown, protocol?: unknown }
  const protocol = Number.isInteger(body.protocol) && Number(body.protocol) >= 2 ? COSMETICS_PROTOCOL : 1
  const selected = cosmeticWear(body.wear)
  const requested = cosmeticPlayers(body.players)
  const items = await gameCatalog()
  const now = Date.now()
  await exec('UPDATE cosmetic_profile SET wear = $1::text[], last_seen = $2 WHERE uuid = $3', [servedWear(selected, items, 1), now, session.uuid])
  const rows = await q<{ uuid: string, wear: string[], owner_id?: string | null, owner_wear?: string[] | null, settings: unknown, owned?: string[] | null }>(
    `SELECT p.uuid, p.wear, owner.owner_id, owner.wear AS owner_wear, owner.settings, owner.owned FROM cosmetic_profile p ${OWNER_WARDROBE}
     WHERE p.uuid = ANY($1::uuid[]) AND p.last_seen > $3`,
    [[...new Set([session.uuid, ...requested])], now, now - COSMETIC_PRESENCE_MS])
  // A profile linked to a Spectra account wears that account's website wardrobe, whatever its game reports.
  const wearOf = (row: typeof rows[number]) => row.owner_id ? servedWear(row.owner_wear ?? [], items, protocol, row.owned ?? []) : servedWear(row.wear, items, protocol)
  const own = rows.find(row => row.uuid === session.uuid)
  const players = rows.filter(row => requested.includes(row.uuid)).map((row) => {
    const wear = wearOf(row)
    return { uuid: row.uuid, wear, badge: true, looks: cosmeticLooks(wear, row.settings, items, protocol) }
  })
  setResponseHeader(event, 'cache-control', 'no-store')
  if (protocol === 1) {
    return { protocol: 1, ttl: 30_000, looks: cosmeticLooks(servedWear(selected, items, 1, own?.owned ?? []), own?.settings, items), players }
  }
  const wear = own ? wearOf(own) : servedWear(selected, items, protocol)
  return {
    protocol, ttl: 30_000, wear, looks: cosmeticLooks(wear, own?.settings, items, protocol), players,
    models: cosmeticModels(new Set([...wear, ...players.flatMap(player => player.wear)]), items),
  }
}

const HASH = /^[a-f0-9]{128}$/

/** A published decoration's bundle, for a game with a live session. Drafts and removed decorations are not served. */
export async function cosmeticModelFile(event: H3Event) {
  const session = await gameSession(event)
  const hash = getRouterParam(event, 'hash') ?? ''
  if (!HASH.test(hash)) throw missing()
  rateLimit(event, { key: `cosmetics-model:${session.uuid}`, limit: 240, windowMs: 60_000 })
  const row = await one<{ content: Buffer }>(`SELECT b.content FROM cosmetic_blob b WHERE b.sha512 = $1 AND EXISTS (
    SELECT 1 FROM version_file f JOIN version v ON v.id = f.version_id JOIN project p ON p.id = v.project_id
    WHERE f.sha512 = b.sha512 AND p.type = 'cosmetic' AND p.status = 'published')`, [hash])
  if (!row) throw missing()
  setResponseHeader(event, 'content-type', 'application/json')
  setResponseHeader(event, 'x-content-type-options', 'nosniff')
  setResponseHeader(event, 'cache-control', 'private, no-store')
  return row.content
}

/**
 * A custom cape image, for a game with a live session, only while someone with a
 * live session wears it: uploaded capes stay private otherwise.
 */
export async function cosmeticCapeFile(event: H3Event) {
  const session = await gameSession(event)
  const hash = getRouterParam(event, 'hash') ?? ''
  if (!HASH.test(hash)) throw missing()
  rateLimit(event, { key: `cosmetics-cape:${session.uuid}`, limit: 120, windowMs: 60_000 })
  const owner = await one<{ user_id: string }>(`SELECT w.user_id FROM cosmetic_wardrobe w
    JOIN cosmetic_cape_upload c ON c.user_id = w.user_id AND c.sha512 = $1
    WHERE EXISTS (SELECT 1 FROM jsonb_each(w.settings) e WHERE e.key = ANY(w.wear) AND e.value->>'cape' = $2)
      AND EXISTS (SELECT 1 FROM cosmetic_session s WHERE s.owner_id = w.user_id AND s.expires > $3)
    LIMIT 1`, [hash, `upload:${hash}`, Date.now()])
  if (!owner) throw missing()
  const { readCapeUpload } = await import('./decoration-capes')
  const content = await readCapeUpload(owner.user_id, hash)
  if (!content) throw missing()
  setResponseHeader(event, 'content-type', 'image/png')
  setResponseHeader(event, 'x-content-type-options', 'nosniff')
  setResponseHeader(event, 'cache-control', 'private, no-store')
  return content
}
