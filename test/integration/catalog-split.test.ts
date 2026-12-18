import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import * as types from '../../shared/utils/catalog-types'
import * as reportRules from '../../shared/utils/reports'
import { testPostgres } from '../helpers/postgres'

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('decorations stay out of the main catalog', () => {
  const server = createServer()
  let base = ''
  let pool: pg.Pool
  let close = async () => {}
  let catalog: typeof import('../../server/utils/catalog')
  let reports: typeof import('../../server/utils/reports')

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...types, ...reportRules, ...db })) vi.stubGlobal(name, fn)
    for (const name of ['defineEventHandler', 'getQuery', 'createError', 'getHeader', 'readBody', 'getRouterParam']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('postMessage', vi.fn())
    vi.stubGlobal('recordStaffAction', vi.fn())
    vi.stubGlobal('notify', vi.fn())
    vi.stubGlobal('requireUser', async (event: unknown) => {
      const user = await db.one('SELECT id, role FROM "user" WHERE id = $1', [h3.getHeader(event, 'x-user') ?? ''])
      if (!user) throw h3.createError({ statusCode: 401 })
      return user
    })
    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    catalog = await import('../../server/utils/catalog')
    reports = await import('../../server/utils/reports')
    vi.stubGlobal('optionalUser', async (event: unknown) => (globalThis as any).requireUser(event).catch(() => null))
    const admin = await import('../../server/utils/admin')
    for (const [name, fn] of Object.entries({ ...admin, ...reports })) vi.stubGlobal(name, fn)

    await pool.query(`INSERT INTO "user"(id, username) VALUES ('maker', 'maker')`)
    const project = (id: string, type: string, slot = '') => pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
      VALUES ($1, $1, $2, 'maker', $1, 's', 'd', 'pending', $3, 1, 1)`, [id, type, slot ? { slot } : {}])
    await project('addon1', 'addon')
    await project('hat1', 'cosmetic', 'head')
    await pool.query(`INSERT INTO version (id, project_id, number, name, channel, held, created) VALUES
      ('va', 'addon1', '1', '1', 'release', TRUE, 1), ('vh', 'hat1', '1', '1', 'release', TRUE, 1)`)
    await pool.query(`INSERT INTO project_comment (id, project_id, author_id, body, created) VALUES ('ch', 'hat1', 'maker', 'x', 1)`)
    await pool.query(`INSERT INTO report (id, reason, item_type, item_id, body, created) VALUES
      ('r-addon', 'spam', 'project', 'addon1', '', 1), ('r-hat', 'spam', 'project', 'hat1', '', 2),
      ('r-hat-version', 'spam', 'version', 'vh', '', 3), ('r-hat-comment', 'spam', 'comment', 'ch', '', 4),
      ('r-user', 'spam', 'user', 'maker', '', 5)`)

    const router = h3.createRouter()
    router.get('/reports', (await import('../../server/api/admin/catalog/reports.get')).default)
    router.patch('/reports/:id', (await import('../../server/api/admin/catalog/reports/[id].patch')).default)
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

  it('lists only decorations among decorations, launcher addons never', async () => {
    const { listDecorations } = await import('../../server/utils/decoration-catalog')
    expect((await listDecorations(undefined, true, true)).map(item => item.projectId)).toEqual(['hat1'])
  })

  it('keeps decorations out of the catalog list, queue, counts and held versions', async () => {
    const queue = await catalog.listProjects({ types: types.PROJECT_CATALOG_TYPES, statuses: ['pending'] })
    expect(queue.hits.map(row => row.id)).toEqual(['addon1'])
    expect(await catalog.queueCounts()).toMatchObject({ pending: 1 })
    expect((await catalog.heldVersions()).map(row => row.id)).toEqual(['va'])
  })

  it('filters the queue by search and by who took the project', async () => {
    await pool.query(`INSERT INTO "user"(id, username) VALUES ('mod-a', 'mod-a'), ('mod-b', 'mod-b')`)
    await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated, reviewer_id) VALUES
      ('boat', 'boat', 'addon', 'maker', 'Boat engines', 's', 'd', 'pending', '{}', 2, 2, 'mod-a'),
      ('cart', 'cart', 'addon', 'maker', 'Cart rails', 's', 'd', 'pending', '{}', 3, 3, 'mod-b')`)
    const ids = async (input: Partial<Parameters<typeof catalog.listProjects>[0]>) => (await catalog.listProjects({
      types: types.PROJECT_CATALOG_TYPES, statuses: ['pending'], sort: 'created', direction: 'asc', ...input,
    })).hits.map(row => row.id)
    expect(await ids({ assigned: { to: 'me', me: 'mod-a' } })).toEqual(['boat'])
    expect(await ids({ assigned: { to: 'others', me: 'mod-a' } })).toEqual(['cart'])
    expect(await ids({ assigned: { to: 'nobody', me: 'mod-a' } })).toEqual(['addon1'])
    expect(await ids({ query: 'boat' })).toEqual(['boat'])
    expect(await ids({ query: 'rails' })).toEqual(['cart'])
    await pool.query(`DELETE FROM project WHERE id IN ('boat', 'cart')`)
  })

  it('splits reports between the catalog and decorations, wherever they point', async () => {
    const ids = async (scope: 'catalog' | 'decorations') => (await reports.listReports({ status: 'open', scope })).rows.map(row => row.id)
    expect(await ids('catalog')).toEqual(['r-addon', 'r-user'])
    expect(await ids('decorations')).toEqual(['r-hat', 'r-hat-version', 'r-hat-comment'])
    expect(await reports.openReportCount()).toBe(2)
    expect(await reports.openReportCount('decorations')).toBe(3)
  })

  it('shows decoration reports to moderators apart from the catalog ones, and lets them decide', async () => {
    await pool.query(`INSERT INTO "user"(id, role) VALUES ('mod', 'moderator'), ('admin', 'admin'), ('fan', 'user') ON CONFLICT DO NOTHING`)
    const get = (as: string, scope = '') => fetch(`${base}/reports${scope && `?scope=${scope}`}`, { headers: { 'x-user': as } })
    expect((await get('fan', 'decorations')).status).toBe(404)
    expect((await get('nobody', 'decorations')).status).toBe(404)
    expect((await (await get('mod')).json()).reports.map((row: any) => row.id)).toEqual(['r-addon', 'r-user'])
    for (const as of ['mod', 'admin']) {
      const body = await (await get(as, 'decorations')).json()
      expect(body.reports.map((row: any) => row.id)).toEqual(['r-hat', 'r-hat-version', 'r-hat-comment'])
      expect(body.open).toBe(3)
    }
    const decided = await fetch(`${base}/reports/r-hat`, {
      method: 'PATCH', headers: { 'x-user': 'mod', 'content-type': 'application/json' }, body: JSON.stringify({ status: 'resolved', note: '' }),
    })
    expect(decided.status).toBe(200)
    expect((await (await get('mod', 'decorations')).json()).open).toBe(2)
  })
})
