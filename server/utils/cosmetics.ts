import { createHash, randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { isAdmin } from '../../shared/utils/staff-roles'
import { BUILTIN_DECORATIONS } from '../../shared/utils/decorations'
import { decorationLook, readWardrobeSettings, type DecorationLook } from '../../shared/utils/decoration-options'
import { one, q, exec } from './db'
import { optionalUser } from './auth'
import { rateLimit, clientIp } from './rateLimit'

export const COSMETIC_IDS = ['crystal_crown', 'moth_wings', 'fox_tail', 'wisp', 'stardust_aura', 'stardust_trail'] as const
export const COSMETIC_SESSION_MS = 24 * 60 * 60 * 1000
export const COSMETIC_PRESENCE_MS = 90_000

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

export function cosmeticWear(input: unknown): string[] {
  if (!Array.isArray(input) || input.length > COSMETIC_IDS.length
    || input.some(id => typeof id !== 'string' || !(COSMETIC_IDS as readonly string[]).includes(id))) {
    throw createError({ statusCode: 400, statusMessage: 'unknown cosmetic' })
  }
  return [...new Set(input)]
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

/**
 * How to draw the options a player chose in their website wardrobe, for what they
 * wear in game. A Minecraft profile takes them from the Spectra account of its
 * newest live session. Decorations left as authored are omitted.
 */
export function cosmeticLooks(wear: string[], saved: unknown): Record<string, DecorationLook> {
  const settings = readWardrobeSettings(BUILTIN_DECORATIONS, wear, saved)
  return Object.fromEntries(Object.entries(settings).map(([id, value]) => [id, decorationLook(BUILTIN_DECORATIONS.find(item => item.id === id)!, value)]))
}

const OWNER_SETTINGS = `LEFT JOIN LATERAL (
    SELECT w.settings FROM cosmetic_session s JOIN cosmetic_wardrobe w ON w.user_id = s.owner_id
    WHERE s.uuid = p.uuid AND s.expires > $2 ORDER BY s.expires DESC LIMIT 1
  ) owner ON TRUE`

/** The signed-in account's looks, so the launcher can preview what the game will draw. */
export async function accountCosmeticLooks(event: H3Event) {
  const user = await optionalUser(event)
  if (!user || (user as { banned?: boolean }).banned || (!cosmeticsArePublic() && !isAdmin(user))) throw missing()
  rateLimit(event, { key: `cosmetics-looks:${user.id}`, limit: 60, windowMs: 60_000 })
  const wardrobe = await one<{ wear: string[], settings: unknown }>('SELECT wear, settings FROM cosmetic_wardrobe WHERE user_id = $1', [user.id])
  setResponseHeader(event, 'cache-control', 'no-store')
  return { protocol: 1, looks: cosmeticLooks(wardrobe?.wear ?? [], wardrobe?.settings) }
}

export async function createCosmeticSession(event: H3Event, read: () => Promise<unknown>) {
  const publicAccess = cosmeticsArePublic()
  // A signed-in launcher links the profile to its account, so the website wardrobe's options reach the game.
  const signedIn = await optionalUser(event)
  const user = (signedIn as { banned?: boolean } | null)?.banned ? null : signedIn
  if (!publicAccess && !isAdmin(user)) throw missing()
  rateLimit(event, { key: `cosmetics-session:${clientIp(event)}`, limit: 20, windowMs: 60_000 })
  const { minecraftToken, wear } = (await read() ?? {}) as { minecraftToken?: unknown, wear?: unknown }
  const selected = cosmeticWear(wear)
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
  const token = randomBytes(32).toString('base64url')
  const expires = Date.now() + COSMETIC_SESSION_MS
  await exec(`INSERT INTO cosmetic_profile(uuid, wear) VALUES ($1, $2::text[])
    ON CONFLICT (uuid) DO UPDATE SET wear = EXCLUDED.wear`, [uuid, selected])
  await exec('DELETE FROM cosmetic_session WHERE expires <= $1', [Date.now()])
  await exec(`DELETE FROM cosmetic_session WHERE token_hash IN (
    SELECT token_hash FROM cosmetic_session WHERE uuid = $1 ORDER BY expires DESC OFFSET 7
  )`, [uuid])
  await exec('INSERT INTO cosmetic_session(token_hash, uuid, expires, owner_id) VALUES ($1, $2, $3, $4)',
    [cosmeticTokenHash(token), uuid, expires, user?.id ?? null])
  const wardrobe = user ? await one<{ settings: unknown }>('SELECT settings FROM cosmetic_wardrobe WHERE user_id = $1', [user.id]) : undefined
  setResponseHeader(event, 'cache-control', 'no-store')
  return { protocol: 1, uuid, token, expires, looks: cosmeticLooks(selected, wardrobe?.settings) }
}

export async function updateCosmeticState(event: H3Event, read: () => Promise<unknown>) {
  const authorization = getHeader(event, 'authorization') ?? ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!/^[\w-]{43}$/.test(token)) throw missing()
  rateLimit(event, { key: `cosmetics-read:${clientIp(event)}`, limit: 1800, windowMs: 60_000 })
  const session = await one<{ uuid: string, role: string | null, banned: boolean | null }>(
    `SELECT s.uuid, u.role, u.banned FROM cosmetic_session s LEFT JOIN "user" u ON u.id = s.owner_id
     WHERE s.token_hash = $1 AND s.expires > $2`,
    [cosmeticTokenHash(token), Date.now()])
  if (!session || (!cosmeticsArePublic() && (!isAdmin(session) || session.banned))) throw missing()
  rateLimit(event, { key: `cosmetics-state:${session.uuid}`, limit: 90, windowMs: 60_000 })
  const { wear, players } = (await read() ?? {}) as { wear?: unknown, players?: unknown }
  const selected = cosmeticWear(wear)
  const requested = cosmeticPlayers(players)
  const now = Date.now()
  await exec('UPDATE cosmetic_profile SET wear = $1::text[], last_seen = $2 WHERE uuid = $3', [selected, now, session.uuid])
  const rows = await q<{ uuid: string, wear: string[], settings: unknown }>(
    `SELECT p.uuid, p.wear, owner.settings FROM cosmetic_profile p ${OWNER_SETTINGS}
     WHERE p.uuid = ANY($1::uuid[]) AND p.last_seen > $3`,
    [[...new Set([session.uuid, ...requested])], now, now - COSMETIC_PRESENCE_MS])
  const own = rows.find(row => row.uuid === session.uuid)
  setResponseHeader(event, 'cache-control', 'no-store')
  return {
    protocol: 1, ttl: 30_000,
    looks: cosmeticLooks(selected, own?.settings),
    players: rows.filter(row => requested.includes(row.uuid)).map(row => ({ uuid: row.uuid, wear: row.wear, badge: true, looks: cosmeticLooks(row.wear, row.settings) })),
  }
}
