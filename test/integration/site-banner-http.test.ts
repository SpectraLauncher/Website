import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as shared from '../../shared/utils/site-banner'
import * as roles from '../../shared/utils/staff-roles'
import { testPostgres } from '../helpers/postgres'

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('site banner over HTTP', () => {
  const server = createServer()
  let base = ''
  let pool: pg.Pool
  let close = async () => {}

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const name of ['defineEventHandler', 'readBody', 'createError', 'getHeader']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('optionalUser', async (event: unknown) =>
      db.one('SELECT id, role FROM "user" WHERE id = $1', [h3.getHeader(event, 'x-user') ?? '']))
    for (const module of [roles, shared, db, await import('../../server/utils/ids'), await import('../../server/utils/audit'),
      await import('../../server/utils/site-banner'), await import('../../server/utils/admin')]) {
      for (const [name, value] of Object.entries(module)) vi.stubGlobal(name, value)
    }

    await pool.query('CREATE TABLE "user" (id TEXT PRIMARY KEY, role TEXT)')
    await pool.query(`INSERT INTO "user"(id, role) VALUES ('owner', 'owner'), ('admin', 'admin'), ('mod', 'moderator'), ('player', NULL)`)
    await pool.query(readFileSync('server/utils/schema-catalog.ts', 'utf8').match(/CREATE TABLE IF NOT EXISTS platform_setting \([\s\S]*?\n {4}\);/)![0])
    await (await import('../../server/utils/schema-audit')).ensureAuditSchema()

    const router = h3.createRouter()
    router.get('/banner', (await import('../../server/api/banner.get')).default)
    router.put('/admin/banner', (await import('../../server/api/admin/banner.put')).default)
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

  beforeEach(async () => { await pool.query('TRUNCATE platform_setting, staff_action') })

  const shown = async () => await (await fetch(`${base}/banner`)).json()
  const save = (body: unknown, as = 'owner') => fetch(`${base}/admin/banner`, {
    method: 'PUT', headers: { 'content-type': 'application/json', ...(as ? { 'x-user': as } : {}) }, body: JSON.stringify(body),
  })
  const sale = { enabled: true, color: '#00AA55', text: ' New year sale ', textPl: '' }

  it('shows the Christmas code until a banner is saved', async () => {
    expect((await shown()).text).toContain('CHRISTMAS')
    expect((await shown()).textPl).toContain('CHRISTMAS')
  })

  it('shows what the owner saved and leaves a trace', async () => {
    expect((await save(sale)).status).toBe(200)
    expect(await shown()).toEqual({ color: '#00aa55', text: 'New year sale', textPl: '' })
    expect((await pool.query('SELECT action, summary FROM staff_action')).rows).toEqual([{ action: 'platform.banner', summary: 'banner: New year sale' }])
  })

  it('gives nothing away while it is off', async () => {
    await save({ ...sale, enabled: false })
    expect(await shown()).toEqual({ color: '#00aa55', text: '', textPl: '' })
  })

  it('refuses what it could not show', async () => {
    for (const change of [{ color: 'red' }, { color: '#fff;position:fixed' }, { text: ' ' }, { text: 'x'.repeat(101) }, { textPl: 'x'.repeat(101) }, { enabled: 'true' }]) {
      expect((await save({ ...sale, ...change })).status, JSON.stringify(change)).toBe(400)
    }
    expect((await shown()).text).toContain('CHRISTMAS')
  })

  it('is changed by the owner alone', async () => {
    for (const as of ['', 'player', 'mod', 'admin']) expect((await save(sale, as)).status, as).toBe(404)
    expect((await shown()).text).toContain('CHRISTMAS')
  })
})
