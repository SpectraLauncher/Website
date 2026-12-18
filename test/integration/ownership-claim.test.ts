import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import * as types from '../../shared/utils/catalog-types'
import * as reportShapes from '../../shared/utils/reports'
import { testPostgres } from '../helpers/postgres'

process.env.BETTER_AUTH_SECRET ||= 'claim-test'

const notify = vi.fn(async () => {})
const http = globalThis.fetch
const proofPage = { text: '' }

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('ownership claims', () => {
  let pool: pg.Pool
  let close = async () => {}
  const server = createServer()
  let base = ''
  let claimCode: (user: string, project: string) => string

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...types, ...reportShapes, ...db })) vi.stubGlobal(name, fn)
    for (const name of ['createError', 'defineEventHandler', 'readBody', 'getHeader', 'getRouterParam']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('fetch', vi.fn(async () => new Response(proofPage.text, { status: 200 })))

    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    await pool.query(`INSERT INTO "user"(id, username, role) VALUES
      ('copier', 'copier', NULL), ('author', 'author', NULL), ('helper', 'helper', NULL), ('mod', 'mod', 'moderator'), ('boss', 'boss', 'admin')`)

    const requireUser = async (event: unknown) => {
      const user = await db.one('SELECT id, role, username FROM "user" WHERE id = $1', [h3.getHeader(event, 'x-user') ?? ''])
      if (!user) throw h3.createError({ statusCode: 401 })
      return user
    }
    vi.stubGlobal('requireUser', requireUser)
    vi.stubGlobal('optionalUser', async (event: unknown) => (globalThis as any).requireUser(event).catch(() => null))
    vi.stubGlobal('requireCatalogRead', async (event: unknown) => requireUser(event))
    vi.stubGlobal('visibleProject', async () => true)
    vi.stubGlobal('rateLimit', () => {})
    vi.stubGlobal('notify', notify)
    vi.stubGlobal('notifyStaff', vi.fn())
    vi.stubGlobal('postMessage', vi.fn())
    vi.stubGlobal('recordStaffAction', vi.fn())

    const claim = await import('../../server/utils/ownership-claim')
    claimCode = claim.claimCode
    const modules = {
      ...await import('../../server/utils/admin'),
      ...await import('../../server/utils/reports'),
      ...await import('../../server/utils/catalog'),
      ...claim,
    }
    for (const [name, fn] of Object.entries(modules)) vi.stubGlobal(name, fn)

    const router = h3.createRouter()
    router.post('/reports', (await import('../../server/api/catalog/reports.post')).default)
    router.get('/project/:slug/claim-code', (await import('../../server/api/catalog/project/[slug]/claim-code.get')).default)
    router.post('/admin/reports/:id/check', (await import('../../server/api/admin/catalog/reports/[id]/check.post')).default)
    router.post('/admin/reports/:id/transfer', (await import('../../server/api/admin/catalog/reports/[id]/transfer.post')).default)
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
  let project = ''
  beforeEach(async () => {
    notify.mockClear()
    project = `p${++n}`
    await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
      VALUES ($1, $1, 'addon', 'copier', $1, 's', 'd', 'published', '{}', 1, 1)`, [project])
    await pool.query(`INSERT INTO project_member (project_id, user_id, permissions, created) VALUES ($1, 'helper', 1, 1)`, [project])
  })

  const call = (method: string, path: string, as: string | null, body?: unknown) => http(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(as ? { 'x-user': as } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then(async res => ({ status: res.status, body: await res.json().catch(() => null) as any }))
  const claim = (as: string, proofUrl = 'https://github.com/author/thing') =>
    call('POST', '/reports', as, { reason: 'ownership', itemType: 'project', itemId: project, body: 'I wrote this', proofUrl })
  const owner = async () => (await pool.query('SELECT owner_id FROM project WHERE id = $1', [project])).rows[0].owner_id

  it('gives the claimant a code, finds it on the linked page, and an admin moves the project', async () => {
    const { body: { code } } = await call('GET', `/project/${project}/claim-code`, 'author')
    expect(code).toBe(claimCode('author', project))
    proofPage.text = `# Thing\n${code}`

    const filed = await claim('author')
    expect(filed.status).toBe(200)
    expect(filed.body.report.claim).toMatchObject({ url: 'https://github.com/author/thing', code, found: true })

    const moved = await call('POST', `/admin/reports/${filed.body.report.id}/transfer`, 'boss', {})
    expect(moved.status).toBe(200)
    expect(moved.body.report.status).toBe('resolved')
    expect(await owner()).toBe('author')
    expect((await pool.query('SELECT count(*)::int AS n FROM project_member WHERE project_id = $1', [project])).rows[0].n).toBe(0)
    expect(notify.mock.calls.map((c: any[]) => c[0].userId).sort()).toEqual(['author', 'copier'])
  })

  it('lets only an admin transfer: nobody, a player and a moderator get nothing', async () => {
    proofPage.text = claimCode('author', project)
    const { body: { report } } = await claim('author')
    expect((await call('POST', `/admin/reports/${report.id}/transfer`, null, {})).status).toBe(404)
    expect((await call('POST', `/admin/reports/${report.id}/transfer`, 'author', {})).status).toBe(404)
    expect((await call('POST', `/admin/reports/${report.id}/transfer`, 'mod', {})).status).toBe(404)
    expect((await call('POST', `/admin/reports/${report.id}/check`, 'author')).status).toBe(404)
    expect(await owner()).toBe('copier')
  })

  it('needs the code on the page, or an admin who says they checked another way', async () => {
    proofPage.text = 'no code here'
    const { body: { report } } = await claim('author')
    expect(report.claim.found).toBe(false)
    expect((await call('POST', `/admin/reports/${report.id}/transfer`, 'boss', {})).status).toBe(409)
    expect(await owner()).toBe('copier')

    proofPage.text = claimCode('author', project)
    const checked = await call('POST', `/admin/reports/${report.id}/check`, 'mod')
    expect(checked.body.report.claim.found).toBe(true)

    proofPage.text = ''
    const other = await claim('helper')
    expect((await call('POST', `/admin/reports/${other.body.report.id}/transfer`, 'boss', { force: true })).status).toBe(200)
    expect(await owner()).toBe('helper')
  })

  it('refuses claims that point anywhere else, on anything but a project, or by the owner', async () => {
    expect((await claim('author', 'https://evil.example/thing')).status).toBe(400)
    expect((await claim('copier')).status).toBe(400)
    const onUser = await call('POST', '/reports', 'author', { reason: 'ownership', itemType: 'user', itemId: 'copier', body: 'x', proofUrl: 'https://github.com/a/b' })
    expect(onUser.status).toBe(400)
  })
})
