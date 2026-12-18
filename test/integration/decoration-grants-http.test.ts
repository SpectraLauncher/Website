import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import { MIGRATIONS } from '../../server/utils/migrations'
import { testPostgres } from '../helpers/postgres'

const ITEM = { id: 'Hx7Lk2Qa', title: 'Lantern hat' }

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('decoration owners and grants over HTTP', () => {
  const server = createServer()
  let base = ''
  let pool: pg.Pool
  let close = async () => {}

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...db })) vi.stubGlobal(name, fn)
    for (const name of ['defineEventHandler', 'readBody', 'createError', 'getRouterParam', 'getHeader']) vi.stubGlobal(name, h3[name])
    const viewer = async (event: unknown) => {
      const id = h3.getHeader(event, 'x-user')
      return (id && await db.one('SELECT id, username, role, banned FROM "user" WHERE id = $1', [id])) || null
    }
    vi.stubGlobal('optionalUser', viewer)
    vi.stubGlobal('requireUser', async (event: unknown) => (await viewer(event)) ?? Promise.reject(h3.createError({ statusCode: 401 })))
    vi.stubGlobal('catalogIsPublic', () => false)
    vi.stubGlobal('listDecorations', async () => [ITEM])
    vi.stubGlobal('listDecorationBundles', async () => [{ id: 'set', title: 'Night set' }])
    const admin = await import('../../server/utils/admin')
    const shop = await import('../../server/utils/decoration-shop')
    const audit = await import('../../server/utils/audit')
    const { requireDecorationAdmin } = await import('../../server/utils/decoration-catalog')
    for (const [name, fn] of Object.entries({ ...admin, ...shop, ...audit, requireDecorationAdmin })) vi.stubGlobal(name, fn)

    await pool.query('CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, role TEXT, banned BOOLEAN DEFAULT FALSE)')
    await pool.query('CREATE TABLE cosmetic_bundle (id TEXT PRIMARY KEY)')
    for (const id of ['007-cosmetic-purchases', '009-decoration-grants']) await pool.query(MIGRATIONS.find(entry => entry.id === id)!.up)
    await (await import('../../server/utils/schema-audit')).ensureAuditSchema()

    const router = h3.createRouter()
    router.get('/decorations/:id/owners', (await import('../../server/api/admin/decorations/[id]/owners.get')).default)
    router.post('/decorations/:id/grants', (await import('../../server/api/admin/decorations/[id]/grants.post')).default)
    const app = h3.createApp()
    app.use(router)
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as any).port}`
  }, 60_000)

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
    vi.unstubAllGlobals()
    await close()
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE staff_action, cosmetic_grant, cosmetic_purchase, "user" CASCADE')
    await pool.query(`INSERT INTO "user"(id, username, role) VALUES
      ('owner', 'boss', 'owner'), ('admin', 'staffer', 'admin'), ('mod', 'mod', 'moderator'),
      ('buyer', 'Buyer', NULL), ('fan', 'fan', NULL)`)
  })

  const owners = (as?: string, id = ITEM.id) => fetch(`${base}/decorations/${id}/owners`, { headers: as ? { 'x-user': as } : {} })
  const grant = (username: string, as?: string, id = ITEM.id) => fetch(`${base}/decorations/${id}/grants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(as ? { 'x-user': as } : {}) },
    body: JSON.stringify({ username }),
  })

  it('answers 404 to anybody but an admin and grants nothing', async () => {
    for (const as of [undefined, 'fan', 'mod']) {
      expect((await owners(as)).status, String(as)).toBe(404)
      expect((await grant('fan', as)).status, String(as)).toBe(404)
    }
    expect((await pool.query('SELECT 1 FROM cosmetic_grant')).rowCount).toBe(0)
  })

  it('grants by username once, records who and when, and a second grant is harmless', async () => {
    const first = await grant('FAN', 'admin')
    expect(first.status).toBe(200)
    expect(await first.json()).toEqual({ granted: true, user: { id: 'fan', username: 'fan' } })
    expect(await (await grant('fan', 'owner')).json()).toMatchObject({ granted: false })
    expect((await pool.query('SELECT user_id, item_id, granted_by, granter FROM cosmetic_grant')).rows).toEqual([
      { user_id: 'fan', item_id: ITEM.id, granted_by: 'admin', granter: 'staffer' },
    ])
    expect((await pool.query(`SELECT action, actor_id FROM staff_action`)).rows).toEqual([{ action: 'cosmetic.grant', actor_id: 'admin' }])
    expect((await grant('nobody', 'admin')).status).toBe(404)
    expect((await grant('fan', 'admin', 'missing')).status).toBe(404)
  })

  it('lists purchases and grants apart and tells who can still wear it after a refund', async () => {
    await pool.query(`INSERT INTO cosmetic_purchase (transaction_id, user_id, kind, ref_id, items, amount_minor, currency, status, created, updated) VALUES
      ('t1', 'buyer', 'bundle', 'set', $1, 500, 'EUR', 'refunded', 1, 1),
      ('t2', 'fan', 'item', $2, $1, 299, 'EUR', 'refunded', 2, 2),
      ('t3', 'mod', 'item', $2, $1, 299, 'EUR', 'pending', 3, 3)`, [[ITEM.id, 'other'], ITEM.id])
    await grant('fan', 'admin')
    const { owners: list } = await (await owners('admin')).json()
    expect(list.map((row: any) => [row.user.username, row.source, row.kind ?? null, row.bundle ?? null, row.status ?? null, row.holds])).toEqual([
      ['fan', 'grant', null, null, null, true],
      ['fan', 'purchase', 'item', null, 'refunded', true],
      ['Buyer', 'purchase', 'bundle', 'Night set', 'refunded', false],
    ])
    expect(list[0].grantedBy).toBe('staffer')
  })
})
