import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import * as types from '../../shared/utils/catalog-types'
import { MIGRATIONS } from '../../server/utils/migrations'
import { testPostgres } from '../helpers/postgres'

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('editing and deleting decorations', () => {
  let pool: pg.Pool
  let close = async () => {}
  const server = createServer()
  const http = globalThis.fetch
  let base = ''

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...types, ...db })) vi.stubGlobal(name, fn)
    for (const name of ['createError', 'defineEventHandler', 'readBody', 'getHeader', 'getRouterParam']) vi.stubGlobal(name, h3[name])
    const viewer = async (event: unknown) => (await db.one('SELECT id, role, username, banned FROM "user" WHERE id = $1', [h3.getHeader(event, 'x-user') ?? ''])) ?? null
    vi.stubGlobal('optionalUser', viewer)
    vi.stubGlobal('catalogIsPublic', () => false)
    vi.stubGlobal('useR2', () => null)

    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    await (await import('../../server/utils/schema-decorations')).ensureDecorationsSchema()
    await (await import('../../server/utils/schema-audit')).ensureAuditSchema()
    for (const id of ['006-decoration-bundles', '007-cosmetic-purchases', '009-decoration-grants']) await pool.query(MIGRATIONS.find(entry => entry.id === id)!.up)
    await pool.query(`INSERT INTO "user"(id, username, role) VALUES ('boss', 'boss', 'admin'), ('mod', 'mod', 'moderator'), ('fan', 'fan', NULL)`)

    const modules = {
      ...await import('../../server/utils/admin'),
      ...await import('../../server/utils/audit'),
      ...await import('../../server/utils/catalog'),
      requireDecorationAdmin: (await import('../../server/utils/decoration-catalog')).requireDecorationAdmin,
    }
    for (const [name, fn] of Object.entries(modules)) vi.stubGlobal(name, fn)

    const router = h3.createRouter()
    router.delete('/decorations/:id', (await import('../../server/api/admin/decorations/[id].delete')).default)
    router.patch('/decorations/:id', (await import('../../server/api/admin/decorations/[id].patch')).default)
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

  let n = 0
  let id = ''
  beforeEach(async () => {
    id = `d${++n}`
    await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
      VALUES ($1, $1, 'cosmetic', 'boss', 'Hat', 's', 'd', 'draft', '{"slot":"head"}', 1, 1)`, [id])
    await pool.query(`INSERT INTO version (id, project_id, number, name, channel, meta, created) VALUES ($1, $1, '1.0.0', '1.0.0', 'release', '{}', 1)`, [id])
    await pool.query(`INSERT INTO cosmetic_blob (sha512, content, created) VALUES ($1, 'x', 1)`, [`hash-${id}`])
    await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary, object_key, created)
      VALUES ($1, $1, 'hat.spectra-cosmetic', 1, 'sha1', $2, TRUE, $3, 1)`, [id, `hash-${id}`, `cosmetics:hash-${id}`])
  })

  const call = (method: string, as: string | null, body?: unknown) => http(`${base}/decorations/${id}`, {
    method,
    headers: { 'content-type': 'application/json', ...(as ? { 'x-user': as } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then(async res => ({ status: res.status, body: await res.json().catch(() => null) as any }))
  const exists = async () => Boolean((await pool.query('SELECT 1 FROM project WHERE id = $1', [id])).rowCount)
  const blob = async () => Boolean((await pool.query('SELECT 1 FROM cosmetic_blob WHERE sha512 = $1', [`hash-${id}`])).rowCount)

  it('answers 404 to anybody but an admin and touches nothing', async () => {
    for (const as of [null, 'fan', 'mod']) {
      expect((await call('DELETE', as)).status, String(as)).toBe(404)
      expect((await call('PATCH', as, { title: 'x', summary: 'y', slug: 'z' })).status, String(as)).toBe(404)
    }
    expect(await exists()).toBe(true)
  })

  it('deletes a draft nobody holds, with its file, and takes it off whoever wore it', async () => {
    await pool.query(`INSERT INTO cosmetic_wardrobe (user_id, wear, updated) VALUES ('fan', ARRAY[$1, 'other'], 1)`, [id])
    expect((await call('DELETE', 'boss')).status).toBe(200)
    expect(await exists()).toBe(false)
    expect(await blob()).toBe(false)
    expect((await pool.query(`SELECT wear FROM cosmetic_wardrobe WHERE user_id = 'fan'`)).rows[0].wear).toEqual(['other'])
    expect((await pool.query(`SELECT action FROM staff_action WHERE subject_id = $1`, [id])).rows).toEqual([{ action: 'cosmetic.delete' }])
  })

  it('keeps anything published, built in, held, being bought or in a bundle', async () => {
    const refused = async (setup: string, params: unknown[] = []) => {
      await pool.query(setup, params)
      expect((await call('DELETE', 'boss')).status, setup).toBe(409)
      expect(await exists()).toBe(true)
      expect(await blob()).toBe(true)
    }
    await refused(`UPDATE project SET status = 'published' WHERE id = $1`, [id])
    await pool.query(`UPDATE project SET status = 'draft', meta = meta || '{"builtinId":"hat"}' WHERE id = $1`, [id])
    expect((await call('DELETE', 'boss')).status).toBe(409)
    await pool.query(`UPDATE project SET meta = meta - 'builtinId' WHERE id = $1`, [id])
    await refused(`INSERT INTO cosmetic_grant (user_id, item_id, created) VALUES ('fan', $1, 1)`, [id])
    await pool.query('DELETE FROM cosmetic_grant')
    await refused(`INSERT INTO cosmetic_purchase (transaction_id, user_id, kind, ref_id, items, amount_minor, currency, status, created, updated)
      VALUES ($1, 'fan', 'item', $2, ARRAY[$2], 100, 'EUR', 'pending', 1, 1)`, [`t-${id}`, id])
    await pool.query('DELETE FROM cosmetic_purchase')
    await refused(`INSERT INTO cosmetic_bundle (id, slug, title, items, created, updated) VALUES ($1, $1, 'Set', ARRAY[$2], 1, 1)`, [`b-${id}`, id])
  })

  it('edits the title and summary, and the slug only while it is a draft', async () => {
    const edited = await call('PATCH', 'boss', { title: ' New hat ', summary: 'Better', slug: 'new-hat' })
    expect(edited).toMatchObject({ status: 200, body: { title: 'New hat', summary: 'Better', slug: 'new-hat' } })
    await pool.query(`UPDATE project SET status = 'published' WHERE id = $1`, [id])
    expect((await call('PATCH', 'boss', { title: 'Hat', summary: 'Better', slug: 'other-hat' })).status).toBe(409)
    expect((await call('PATCH', 'boss', { title: 'Hat', summary: 'Best', slug: 'new-hat' })).status).toBe(200)
    expect((await pool.query('SELECT title, summary, slug FROM project WHERE id = $1', [id])).rows[0]).toEqual({ title: 'Hat', summary: 'Best', slug: 'new-hat' })
    expect((await call('PATCH', 'boss', { title: '', summary: 'x', slug: 'new-hat' })).status).toBe(400)
  })
})
