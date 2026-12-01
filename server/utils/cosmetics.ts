import { createHash, randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { isAdmin } from '../../shared/utils/staff-roles'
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

export async function createCosmeticSession(event: H3Event, read: () => Promise<unknown>) {
  const publicAccess = cosmeticsArePublic()
  const user = publicAccess ? null : await optionalUser(event)
  if (!publicAccess && (!isAdmin(user) || (user as { banned?: boolean } | null)?.banned)) throw missing()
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
  setResponseHeader(event, 'cache-control', 'no-store')
  return { protocol: 1, uuid, token, expires }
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
  const rows = requested.length ? await q<{ uuid: string, wear: string[] }>(
    'SELECT uuid, wear FROM cosmetic_profile WHERE uuid = ANY($1::uuid[]) AND last_seen > $2',
    [requested, now - COSMETIC_PRESENCE_MS]) : []
  setResponseHeader(event, 'cache-control', 'no-store')
  return { protocol: 1, ttl: 30_000, players: rows.map(row => ({ uuid: row.uuid, wear: row.wear, badge: true })) }
}
