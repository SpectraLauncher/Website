import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import { testPostgres } from '../helpers/postgres'

const REPORT = `---- Minecraft Crash Report ----
Description: Rendering overlay

java.lang.IllegalStateException: broken
	at net.example.Mod.render(Mod.java:10)
`

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('crash reports over HTTP', () => {
  const server = createServer()
  let base = ''
  let pool: pg.Pool
  let close = async () => {}

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const name of ['defineEventHandler', 'readBody', 'createError', 'getRouterParam', 'getHeader', 'getQuery']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('optionalUser', async (event: unknown) =>
      db.one('SELECT id, role FROM "user" WHERE id = $1', [h3.getHeader(event, 'x-user') ?? '']))
    for (const module of [roles, db, await import('../../server/utils/ids'), await import('../../server/utils/telemetry'),
      await import('../../server/utils/crash-reports'), await import('../../server/utils/admin')]) {
      for (const [name, value] of Object.entries(module)) vi.stubGlobal(name, value)
    }

    await pool.query('CREATE TABLE "user" (id TEXT PRIMARY KEY, role TEXT)')
    await pool.query(`INSERT INTO "user"(id, role) VALUES ('admin', 'admin'), ('mod', 'moderator'), ('player', NULL)`)
    const schema = (await import('node:fs')).readFileSync('server/utils/schema.ts', 'utf8')
    await pool.query(schema.match(/CREATE TABLE IF NOT EXISTS crash_reports \([\s\S]*?created DESC\);/)![0])

    const router = h3.createRouter()
    router.post('/crash-reports', (await import('../../server/api/crash-reports.post')).default)
    router.get('/admin/crash-reports', (await import('../../server/api/admin/crash-reports.get')).default)
    router.get('/admin/crash-reports/:id', (await import('../../server/api/admin/crash-reports/[id].get')).default)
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

  beforeEach(async () => { await pool.query('TRUNCATE crash_reports') })

  const send = (body: unknown) => fetch(`${base}/crash-reports`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const get = (path: string, as?: string) => fetch(`${base}/admin/crash-reports${path}`, { headers: as ? { 'x-user': as } : {} })
  const stored = async () => (await pool.query('SELECT * FROM crash_reports ORDER BY created')).rows

  it('stores what the launcher sends and answers with its number', async () => {
    const answer = await send({ version: '1.4.0', os: 'windows', arch: 'x86_64', mc: '1.21.1', loader: 'fabric', code: -1, report: `${REPORT}\0`, log: '[WARN] launcher\0' })
    expect(answer.status).toBe(200)
    const { id } = await answer.json()
    expect(Object.keys(await (await get(`/${id}`, 'admin')).json()).sort())
      .toEqual(['arch', 'code', 'created', 'id', 'loader', 'log', 'mc', 'os', 'report', 'signature', 'title', 'version'])
    expect(await stored()).toMatchObject([{ id, title: 'java.lang.IllegalStateException: broken', version: '1.4.0', mc: '1.21.1', loader: 'fabric', code: -1, report: REPORT, log: '[WARN] launcher' }])
  })

  it('refuses anything that is not a crash report of a sane size', async () => {
    for (const body of [null, [], {}, { report: 5 }, { report: 'hello' }]) expect((await send(body)).status, JSON.stringify(body)).toBe(400)
    expect((await send({ report: REPORT + 'x'.repeat(256 * 1024) })).status).toBe(413)
    expect((await send({ report: REPORT + 'x'.repeat(1024 * 1024) })).status).toBe(413)
    expect((await send({ report: REPORT, log: 'x'.repeat(256 * 1024 + 1) })).status).toBe(413)
    expect(await stored()).toEqual([])
  })

  it('drops odd details instead of the report', async () => {
    expect((await send({ report: REPORT, version: { a: 1 }, os: 'x'.repeat(99), code: 1e99, log: 5 })).status).toBe(200)
    expect(await stored()).toMatchObject([{ version: null, os: 'x'.repeat(16), code: null, log: null }])
  })

  it('forgets reports after 90 days', async () => {
    const insert = 'INSERT INTO crash_reports (id, created, signature, title, report) VALUES ($1, $2, $1, $1, $1)'
    await pool.query(insert, ['old', Date.now() - 91 * 86_400_000])
    await pool.query(insert, ['kept', Date.now() - 89 * 86_400_000])
    await (await import('../../server/utils/crash-reports')).pruneCrashReports()
    expect((await stored()).map(row => row.id)).toEqual(['kept'])
  })

  it('answers 404 to everybody below an admin', async () => {
    const { id } = await (await send({ report: REPORT })).json()
    for (const path of ['', `/${id}`, '/missing']) {
      for (const as of [undefined, 'player', 'mod']) expect((await get(path, as)).status, `${path} as ${as}`).toBe(404)
    }
    expect((await get('/missing', 'admin')).status).toBe(404)
  })

  it('groups the same crash and lists its reports', async () => {
    for (const mc of ['1.21.1', '1.20.1']) await send({ mc, loader: 'fabric', report: REPORT })
    await send({ report: REPORT.replace('render', 'tick') })
    const { totals, groups } = await (await get('', 'admin')).json()
    expect(groups).toMatchObject([{ count: 2, mc: ['1.20.1', '1.21.1'], loaders: ['fabric'], versions: null }, { count: 1, mc: null, loaders: null }])
    expect(totals).toEqual({ day: 3, week: 3, all: 3, crashes: 2 })
    const { reports } = await (await get(`?signature=${groups[0].signature}`, 'admin')).json()
    expect(reports).toHaveLength(2)
    expect(reports[0]).not.toHaveProperty('report')
    expect(reports[0]).not.toHaveProperty('log')
  })
})
