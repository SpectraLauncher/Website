import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as shared from '../../shared/utils/mod-sides'
import * as roles from '../../shared/utils/staff-roles'
import { testPostgres } from '../helpers/postgres'

const jar = (name: string) => readFileSync(`test/fixtures/${name}`)
const JARS: Record<string, Buffer> = { 'fabric.jar': jar('sample-fabric-mod.jar'), 'neoforge.jar': jar('Jade-1.21.1-NeoForge-15.10.6.jar'), 'broken.jar': Buffer.from('no jar') }
const version = (loader: string, file: string) => ({ loaders: [loader], files: [{ url: `https://cdn.modrinth.com/data/${file}`, filename: file, primary: true, hashes: { sha512: file } }] })
const MODRINTH: Record<string, unknown> = {
  '/v2/project/mod': { id: 'mod', title: 'Test Mod' },
  '/v2/project/mod/version': [version('fabric', 'fabric.jar'), version('fabric', 'broken.jar'), version('neoforge', 'neoforge.jar')],
  '/v2/project/broken': { id: 'broken', title: 'Broken' },
  '/v2/project/broken/version': [version('fabric', 'broken.jar')],
  '/v2/search': { hits: [{ project_id: 'mod', title: 'Test Mod', description: 'About', icon_url: null, client_side: 'required', server_side: 'optional', downloads: 5 }], total_hits: 41 },
}

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('mod sides over HTTP', () => {
  const server = createServer()
  const realFetch = globalThis.fetch
  let base = ''
  let pool: pg.Pool
  let close = async () => {}

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const name of ['defineEventHandler', 'readBody', 'createError', 'getRouterParam', 'getHeader', 'getQuery', 'setHeader']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input))
      if (url.hostname === 'cdn.modrinth.com') return new Response(new Uint8Array(JARS[url.pathname.split('/').at(-1)!]!))
      if (url.hostname !== 'api.modrinth.com') return realFetch(input, init)
      const answer = MODRINTH[url.pathname]
      return answer ? Response.json(answer) : new Response('', { status: 404 })
    })
    vi.doMock('../../server/utils/catalog', () => ({
      projectByIdOrSlug: (id: string) => db.one('SELECT * FROM project WHERE id = $1', [id]),
      listProjects: async (input: { query?: string }) => ({
        total: 1, hits: await db.q(`SELECT id, title, NULL AS icon, ARRAY['server'] AS environment FROM project WHERE title ILIKE '%' || $1 || '%' ORDER BY id`, [input.query]),
      }),
    }))
    vi.stubGlobal('optionalUser', async (event: unknown) =>
      db.one('SELECT id, role FROM "user" WHERE id = $1', [h3.getHeader(event, 'x-user') ?? '']))
    for (const module of [roles, shared, db, await import('../../server/utils/ids'), await import('../../server/utils/audit'),
      await import('../../server/utils/modrinth-api'), await import('../../server/utils/mod-sides'), await import('../../server/utils/admin')]) {
      for (const [name, value] of Object.entries(module)) vi.stubGlobal(name, value)
    }

    await pool.query('CREATE TABLE "user" (id TEXT PRIMARY KEY, role TEXT)')
    await pool.query(`INSERT INTO "user"(id, role) VALUES ('admin', 'admin'), ('mod', 'moderator'), ('player', NULL)`)
    await pool.query(`CREATE TABLE project (id TEXT PRIMARY KEY, title TEXT);
      CREATE TABLE version (id SERIAL, project_id TEXT, held BOOLEAN DEFAULT FALSE, meta JSONB DEFAULT '{}')`)
    await pool.query(`INSERT INTO project VALUES ('ours', 'Our Mod'), ('silent', 'Silent Mod')`)
    await pool.query(`INSERT INTO version(project_id, held, meta) VALUES
      ('ours', FALSE, '{"modId": "our_mod"}'), ('ours', FALSE, '{"modId": "our-mod"}'), ('ours', TRUE, '{"modId": "sodium"}'), ('silent', FALSE, '{}')`)
    await pool.query(readFileSync('server/utils/schema.ts', 'utf8').match(/CREATE TABLE IF NOT EXISTS mod_side \([\s\S]*?\n {4}\);/)![0])
    await (await import('../../server/utils/schema-audit')).ensureAuditSchema()

    const router = h3.createRouter()
    router.get('/launcher/mod-sides', (await import('../../server/api/launcher/mod-sides.get')).default)
    router.get('/admin/mod-sides', (await import('../../server/api/admin/mod-sides.get')).default)
    router.post('/admin/mod-sides', (await import('../../server/api/admin/mod-sides.post')).default)
    router.get('/admin/mod-sides/search', (await import('../../server/api/admin/mod-sides/search.get')).default)
    router.delete('/admin/mod-sides/:id', (await import('../../server/api/admin/mod-sides/[id].delete')).default)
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

  beforeEach(async () => { await pool.query('TRUNCATE mod_side, staff_action') })

  const ask = (method: string, path = '', body?: unknown, as: string | undefined = 'admin') => realFetch(`${base}/admin/mod-sides${path}`, {
    method, headers: { 'content-type': 'application/json', ...(as ? { 'x-user': as } : {}) }, body: body ? JSON.stringify(body) : undefined,
  })
  const launcher = async () => await (await realFetch(`${base}/launcher/mod-sides`)).json()

  it('saves a Modrinth mod under the id of every loader', async () => {
    const answer = await ask('POST', '', { project: 'mod', side: 'both' })
    expect(answer.status).toBe(200)
    expect((await answer.json()).ids.sort()).toEqual(['jade', 'spectra_test'])
    expect(await launcher()).toEqual({ jade: 'both', spectra_test: 'both' })
    expect((await (await ask('GET')).json()).mods).toMatchObject([
      { id: 'jade', name: 'Test Mod', side: 'both', modrinth: 'mod' }, { id: 'spectra_test', name: 'Test Mod', side: 'both', modrinth: 'mod' },
    ])
    expect((await pool.query('SELECT action, summary FROM staff_action')).rows).toEqual([{ action: 'mod-side.set', summary: 'Test Mod → both' }])
  })

  it('saves a mod of our own catalog under the ids of its public files', async () => {
    const answer = await ask('POST', '', { source: 'spectra', project: 'ours', side: 'server' })
    expect((await answer.json()).ids.sort()).toEqual(['our-mod', 'our_mod'])
    expect(await launcher()).toEqual({ 'our-mod': 'server', 'our_mod': 'server' })
    expect((await ask('POST', '', { source: 'spectra', project: 'silent', side: 'both' })).status).toBe(422)
  })

  it('takes an id by hand, changes it and forgets it', async () => {
    await ask('POST', '', { id: ' Iris ', side: 'both' })
    await ask('POST', '', { id: 'iris', side: 'client' })
    expect((await (await ask('GET')).json()).mods).toMatchObject([{ id: 'iris', name: '', side: 'client', modrinth: null }])
    expect(await (await ask('DELETE', '/iris')).json()).toEqual({ mods: [] })
  })

  it('keeps the name and the page of a mod changed by its id', async () => {
    await ask('POST', '', { project: 'mod', side: 'both' })
    await ask('POST', '', { id: 'jade', side: 'client' })
    expect((await (await ask('GET')).json()).mods[0]).toMatchObject({ id: 'jade', name: 'Test Mod', side: 'client', modrinth: 'mod' })
    await ask('DELETE', '/jade')
    await ask('DELETE', '/spectra_test')
    expect(await launcher()).toEqual({})
  })

  it('refuses what a launcher could not use', async () => {
    expect((await ask('POST', '', { id: 'iris', side: 'nowhere' })).status).toBe(400)
    for (const id of ['', 'two words', '../x', '__proto__', 'x'.repeat(65), 5]) expect((await ask('POST', '', { id, side: 'both' })).status, String(id)).toBe(400)
    expect((await ask('POST', '', { project: 'missing', side: 'both' })).status).toBe(404)
    expect((await ask('POST', '', { project: 'broken', side: 'both' })).status).toBe(422)
    expect(await launcher()).toEqual({})
  })

  it('lists the mods of both catalogs', async () => {
    expect(await (await ask('GET', '/search?source=modrinth&page=2')).json())
      .toEqual({ total: 41, hits: [{ project: 'mod', name: 'Test Mod', icon: null, client: 'required', server: 'optional', ids: [] }] })
    const ours = await (await ask('GET', '/search?source=spectra&q=our')).json()
    expect(ours.hits).toEqual([{ project: 'ours', name: 'Our Mod', icon: null, client: 'unsupported', server: 'supported', ids: expect.arrayContaining(['our-mod', 'our_mod']) }])
  })

  it('answers 404 to everybody below an admin', async () => {
    for (const as of ['', 'player', 'mod']) {
      for (const [method, path, body] of [['GET', ''], ['POST', '', { id: 'iris', side: 'both' }], ['DELETE', '/iris'], ['GET', '/search?q=x']] as const) {
        expect((await ask(method, path, body, as)).status, `${method} ${path} as ${as}`).toBe(404)
      }
    }
    expect(await launcher()).toEqual({})
  })
})
