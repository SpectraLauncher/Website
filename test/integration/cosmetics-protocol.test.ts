import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { runtimeConfig } from '../setup/globals'
import { cosmeticsPostgres } from '../helpers/cosmetics-postgres'

const database = vi.hoisted(() => ({ pool: null as import('pg').Pool | null, prices: {} as Record<string, number> }))
const LANTERN = 'Hx7Lk2Qa', DRAFT = 'Dr4ft000', CAPE = 'Cp9Rt4Zm'
const hash = (letter: string) => letter.repeat(128)
vi.mock('../../server/utils/auth', () => ({ optionalUser: async () => null }))
vi.mock('../../server/utils/rateLimit', () => ({ rateLimit: () => {}, clientIp: () => '127.0.0.1' }))
vi.mock('../../server/utils/decoration-capes', () => ({ readCapeUpload: async () => Buffer.from('cape png') }))
vi.mock('../../server/utils/db', () => ({
  one: async (sql: string, params: unknown[]) => (await database.pool!.query(sql, params)).rows[0],
  q: async (sql: string, params: unknown[]) => (await database.pool!.query(sql, params)).rows,
  exec: async (sql: string, params: unknown[]) => (await database.pool!.query(sql, params)).rowCount,
}))
// The published catalog, as listDecorations reads it from the same tables.
vi.mock('../../server/utils/decoration-catalog', async () => {
  const { BUILTIN_DECORATIONS } = await import('../../shared/utils/decorations')
  const url = (letter: string) => `/api/catalog/decorations/files/${letter.repeat(128)}/bundle.spectra-cosmetic`
  return {
    listDecorations: async () => {
      const published = (await database.pool!.query(`SELECT id FROM project WHERE status = 'published'`)).rows.map(row => row.id)
      return [
        ...BUILTIN_DECORATIONS.map(item => ({ ...item, builtinId: item.id, assetUrl: url('a') })),
        { id: 'Hx7Lk2Qa', slug: 'lantern-hat', title: 'Lantern hat', summary: '', slot: 'head', priceMinor: 0, currency: 'EUR', assetUrl: url('b') },
        { id: 'Cp9Rt4Zm', slug: 'storm-cape', title: 'Storm cape', summary: '', slot: 'cloak', priceMinor: 0, currency: 'EUR', assetUrl: url('c'), cape: { custom: true, presets: [{ id: 'default', label: 'Default', width: 64, height: 32 }] } },
      ].filter(item => item.builtinId || published.includes(item.id)).map(item => ({ ...item, priceMinor: database.prices[item.id] ?? 0 }))
    },
  }
})

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('game protocol 2 against PostgreSQL', () => {
  const host = '3c5ae9e3-4797-4f36-a037-b32f7977cf02', guest = 'c157afbf-d3ae-3ee2-a8ed-c832d4745939'
  const server = createServer()
  let postgres: Awaited<ReturnType<typeof cosmeticsPostgres>>
  let base = ''

  beforeAll(async () => {
    postgres = await cosmeticsPostgres()
    database.pool = postgres.pool
    await postgres.pool.query(`INSERT INTO "user"(id, role) VALUES ('second-account', 'user')`)
    for (const [id, status, letter] of [[LANTERN, 'published', 'b'], [DRAFT, 'draft', 'd'], [CAPE, 'published', 'c']] as const) {
      await postgres.pool.query('INSERT INTO project(id, type, status) VALUES ($1, $2, $3)', [id, 'cosmetic', status])
      await postgres.pool.query('INSERT INTO version(id, project_id) VALUES ($1, $1)', [id])
      await postgres.pool.query('INSERT INTO version_file(id, version_id, sha512) VALUES ($1, $1, $2)', [id, hash(letter)])
      await postgres.pool.query('INSERT INTO cosmetic_blob(sha512, content) VALUES ($1, $2)', [hash(letter), Buffer.from(`{"format":1,"id":"${id}"}`)])
    }
    await postgres.pool.query('INSERT INTO cosmetic_cape_upload(user_id, sha512) VALUES ($1, $2)', ['game-test-admin', hash('e')])
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    for (const name of ['defineEventHandler', 'readBody', 'getHeader', 'setResponseHeader', 'getRouterParam']) vi.stubGlobal(name, h3[name])
    const app = h3.createApp()
    app.use(h3.createRouter()
      .post('/state', (await import('../../server/api/cosmetics/state.post')).default)
      .get('/models/:hash', (await import('../../server/api/cosmetics/models/[hash].get')).default)
      .get('/capes/:hash', (await import('../../server/api/cosmetics/capes/[hash].get')).default))
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  })

  beforeEach(async () => {
    database.prices = {}
    await postgres.pool.query('DELETE FROM cosmetic_purchase; DELETE FROM cosmetic_grant')
    runtimeConfig.cosmeticsPublic = true
    const { forgetGameCatalog } = await import('../../server/utils/cosmetics')
    forgetGameCatalog()
    await postgres.pool.query(`UPDATE project SET status = 'published' WHERE id = $1`, [LANTERN])
    await postgres.pool.query('DELETE FROM cosmetic_wardrobe')
    await postgres.pool.query('INSERT INTO cosmetic_wardrobe(user_id, wear, revision, settings) VALUES ($1, $2, 3, $3)',
      ['game-test-admin', [LANTERN, 'wisp', CAPE], { [LANTERN]: { height: 1 }, wisp: { side: 'right' }, [CAPE]: { cape: `upload:${hash('e')}` } }])
    await postgres.pool.query('UPDATE cosmetic_session SET owner_id = CASE WHEN uuid = $1 THEN $2 ELSE NULL END, expires = $3', [host, 'game-test-admin', Date.now() + 600_000])
  })

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
    await postgres?.close()
    runtimeConfig.cosmeticsPublic = false
    vi.unstubAllGlobals()
  })

  const post = async (letter: string, body: object) => {
    const response = await fetch(`${base}/state`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${letter.repeat(43)}` }, body: JSON.stringify(body) })
    expect(response.status).toBe(200)
    return response.json() as Promise<any>
  }
  const get = (path: string, letter = 'g') => fetch(`${base}${path}`, { headers: { authorization: `Bearer ${letter.repeat(43)}` } })

  it('a game launched with an outdated outfit still wears the website wardrobe and leaves it unchanged', async () => {
    const own = await post('h', { protocol: 2, wear: ['fox_tail'], players: [] })
    expect(own.wear).toEqual([LANTERN, 'wisp', CAPE])
    expect(own.looks).toEqual({ [LANTERN]: { height: 1 }, wisp: { mirror: true }, [CAPE]: { cape: `upload:${hash('e')}` } })
    expect(own.models[LANTERN]).toEqual({ sha512: hash('b'), slot: 'head' })
    const wardrobe = (await postgres.pool.query('SELECT wear, revision FROM cosmetic_wardrobe WHERE user_id = $1', ['game-test-admin'])).rows[0]
    expect(wardrobe).toEqual({ wear: [LANTERN, 'wisp', CAPE], revision: 3 })
  })

  it('two profiles see each other’s new decorations; a protocol 1 game only the bundled ones', async () => {
    await post('h', { protocol: 2, wear: [], players: [] })
    await post('g', { protocol: 2, wear: ['fox_tail'], players: [] })
    const seenByGuest = await post('g', { protocol: 2, wear: ['fox_tail'], players: [host] })
    expect(seenByGuest.players).toEqual([{ uuid: host, wear: [LANTERN, 'wisp', CAPE], badge: true, looks: expect.objectContaining({ [LANTERN]: { height: 1 } }) }])
    expect(Object.keys(seenByGuest.models).sort()).toEqual([CAPE, LANTERN, 'fox_tail', 'wisp'].sort())
    const seenByHost = await post('h', { protocol: 2, wear: [], players: [guest] })
    expect(seenByHost.players[0].wear).toEqual(['fox_tail'])
    const old = await post('g', { wear: ['fox_tail'], players: [host] })
    expect(old).toEqual({ protocol: 1, ttl: 30_000, looks: {}, players: [{ uuid: host, wear: ['wisp'], badge: true, looks: { wisp: { mirror: true } } }] })
  })

  it('a paid decoration is drawn only while its owner has a completed, unrefunded purchase', async () => {
    database.prices[LANTERN] = 299
    const { applyPaddleEvent, ownedDecorations } = await import('../../server/utils/decoration-shop')
    expect((await post('h', { protocol: 2, wear: [], players: [] })).wear).toEqual(['wisp', CAPE])
    expect((await post('g', { protocol: 2, wear: [LANTERN], players: [host] })).players[0].wear).toEqual(['wisp', CAPE])
    await postgres.pool.query(`INSERT INTO cosmetic_purchase (transaction_id, user_id, kind, ref_id, items, amount_minor, currency, created, updated)
      VALUES ('txn_lantern', 'game-test-admin', 'item', $1, $2, 299, 'EUR', 0, 0)`, [LANTERN, [LANTERN]])
    await applyPaddleEvent({ event_type: 'transaction.completed', data: { id: 'txn_lantern', custom_data: { shop: 'spectra-decorations', userId: 'second-account' } } })
    expect(await ownedDecorations('game-test-admin')).toEqual([])
    await applyPaddleEvent({ event_type: 'transaction.completed', data: { id: 'txn_lantern', custom_data: { shop: 'spectra-decorations', userId: 'game-test-admin' } } })
    await applyPaddleEvent({ event_type: 'transaction.completed', data: { id: 'txn_lantern', custom_data: { shop: 'spectra-decorations', userId: 'game-test-admin' } } })
    expect(await ownedDecorations('game-test-admin')).toEqual([LANTERN])
    expect((await post('h', { protocol: 2, wear: [], players: [] })).wear).toEqual([LANTERN, 'wisp', CAPE])
    expect((await post('g', { protocol: 2, wear: [LANTERN], players: [host] })).players[0].wear).toEqual([LANTERN, 'wisp', CAPE])
    // An unlinked game naming a paid decoration in its own report never wears it.
    expect((await post('g', { protocol: 2, wear: [LANTERN], players: [] })).wear).toEqual([])
    await applyPaddleEvent({ event_type: 'adjustment.created', data: { transaction_id: 'txn_lantern', action: 'refund', type: 'full', status: 'pending_approval' } })
    expect(await ownedDecorations('game-test-admin')).toEqual([LANTERN])
    await applyPaddleEvent({ event_type: 'adjustment.updated', data: { transaction_id: 'txn_lantern', action: 'refund', type: 'full', status: 'approved' } })
    expect(await ownedDecorations('game-test-admin')).toEqual([])
    expect((await post('h', { protocol: 2, wear: [], players: [] })).wear).toEqual(['wisp', CAPE])
    const wardrobe = (await postgres.pool.query('SELECT wear FROM cosmetic_wardrobe WHERE user_id = $1', ['game-test-admin'])).rows[0]
    expect(wardrobe.wear).toEqual([LANTERN, 'wisp', CAPE])
  })

  it('a granted decoration is worn without a purchase, survives a refund and granting it twice keeps the first grant', async () => {
    database.prices[LANTERN] = 299
    const { applyPaddleEvent, grantDecoration, ownedDecorations } = await import('../../server/utils/decoration-shop')
    await postgres.pool.query(`INSERT INTO cosmetic_purchase (transaction_id, user_id, kind, ref_id, items, amount_minor, currency, status, created, updated)
      VALUES ('txn_set', 'game-test-admin', 'bundle', 'set', $1, 299, 'EUR', 'completed', 0, 0)`, [[LANTERN]])
    expect(await grantDecoration(LANTERN, 'game-test-admin', { id: 'second-account', username: 'staff' })).toBe(true)
    expect(await grantDecoration(LANTERN, 'game-test-admin', { id: 'game-test-admin', username: 'other' })).toBe(false)
    expect((await postgres.pool.query('SELECT granter FROM cosmetic_grant')).rows).toEqual([{ granter: 'staff' }])
    await applyPaddleEvent({ event_type: 'adjustment.updated', data: { transaction_id: 'txn_set', action: 'refund', type: 'full', status: 'approved' } })
    expect(await ownedDecorations('game-test-admin')).toEqual([LANTERN])
    expect((await post('h', { protocol: 2, wear: [], players: [] })).wear).toEqual([LANTERN, 'wisp', CAPE])
    await postgres.pool.query('DELETE FROM cosmetic_grant')
    expect((await post('h', { protocol: 2, wear: [], players: [] })).wear).toEqual(['wisp', CAPE])
  })

  it('an unpublished decoration disappears from the outfit and its bundle is no longer served', async () => {
    expect(await (await get(`/models/${hash('b')}`)).text()).toContain(LANTERN)
    expect((await get(`/models/${hash('d')}`)).status).toBe(404)
    await postgres.pool.query(`UPDATE project SET status = 'draft' WHERE id = $1`, [LANTERN])
    ;(await import('../../server/utils/cosmetics')).forgetGameCatalog()
    expect((await post('h', { protocol: 2, wear: [], players: [] })).wear).toEqual(['wisp', CAPE])
    expect((await get(`/models/${hash('b')}`)).status).toBe(404)
    expect((await get(`/models/${hash('b')}`, 'x')).status).toBe(404)
  })

  it('a custom cape is served only while a live session wears it', async () => {
    expect(await (await get(`/capes/${hash('e')}`)).text()).toBe('cape png')
    await postgres.pool.query(`UPDATE cosmetic_wardrobe SET wear = ARRAY['wisp']`)
    expect((await get(`/capes/${hash('e')}`)).status).toBe(404)
    await postgres.pool.query(`UPDATE cosmetic_wardrobe SET wear = ARRAY[$1]`, [CAPE])
    await postgres.pool.query('UPDATE cosmetic_session SET expires = 0 WHERE uuid = $1', [host])
    expect((await get(`/capes/${hash('e')}`)).status).toBe(404)
  })

  it('switching the launcher to another account shows that account’s outfit, never the previous one', async () => {
    await postgres.pool.query('INSERT INTO cosmetic_wardrobe(user_id, wear, settings) VALUES ($1, $2, $3)', ['second-account', ['fox_tail'], {}])
    const { cosmeticTokenHash } = await import('../../server/utils/cosmetics')
    await postgres.pool.query('INSERT INTO cosmetic_session(token_hash, uuid, owner_id, expires) VALUES ($1, $2, $3, $4)', [cosmeticTokenHash('n'.repeat(43)), host, 'second-account', Date.now() + 900_000])
    const own = await post('n', { protocol: 2, wear: [], players: [] })
    expect(own.wear).toEqual(['fox_tail'])
    expect(own.looks).toEqual({})
    await postgres.pool.query('DELETE FROM cosmetic_session WHERE owner_id = $1', ['second-account'])
  })
})
