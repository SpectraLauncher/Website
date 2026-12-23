import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as types from '../../shared/utils/catalog-types'
import { testPostgres } from '../helpers/postgres'

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('server projects', () => {
  let pool: pg.Pool
  let close = async () => {}
  let catalog: typeof import('../../server/utils/catalog')
  let servers: typeof import('../../server/utils/server-projects')

  const project = async (id: string) => (await catalog.projectByIdOrSlug(id))!
  const ids = async (query: Parameters<typeof catalog.listProjects>[0]) =>
    (await catalog.listProjects({ type: 'server', ...query })).hits.map(row => row.id)
  const due = () => pool.query('UPDATE server_status SET checked = 1')

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...types, ...db })) vi.stubGlobal(name, fn)
    vi.stubGlobal('createError', (e: { statusMessage: string }) => Object.assign(new Error(e.statusMessage), e))
    vi.stubGlobal('getHeader', () => 'Launcher')
    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    catalog = await import('../../server/utils/catalog')
    servers = await import('../../server/utils/server-projects')

    await pool.query(`INSERT INTO "user"(id, username) VALUES ('maker', 'maker')`)
    const add = (id: string, type: string, status: string, categories: string[]) => pool.query(
      `INSERT INTO project (id, slug, type, owner_id, title, status, categories, created, updated) VALUES ($1, $1, $2, 'maker', $1, $3, $4, 1, 1)`,
      [id, type, status, categories])
    await add('survival', 'server', 'published', ['smp', 'pvp'])
    await add('arena', 'server', 'published', ['minigames', 'pvp'])
    await add('modded', 'server', 'published', ['smp', 'pve'])
    await add('draft', 'server', 'draft', [])
    await add('pack', 'modpack', 'published', [])
    await add('hidden', 'modpack', 'draft', [])
    await pool.query(`INSERT INTO version (id, project_id, number, name, channel, game_versions, loaders, created, held) VALUES
      ('pack-1', 'pack', '1.2', '1.2', 'release', '{1.20.1}', '{fabric}', 1, FALSE), ('hidden-1', 'hidden', '1', '1', 'release', '{1.20.1}', '{fabric}', 1, FALSE)`)
    await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary, object_key, created)
      VALUES ('pack-file', 'pack-1', 'pack.mrpack', 1, 'a', 'b', TRUE, 'k', 1)`)
  }, 60_000)

  afterAll(async () => { vi.unstubAllGlobals(); await close() })

  it('saves the details and refuses the ones that make no sense', async () => {
    const vanilla = { region: 'europe', languages: ['pl'], gameVersions: ['1.21', '1.21.4'], recommended: '1.21.4' }
    await servers.saveServer(await project('survival'), { address: 'survival.example.com', ...vanilla })
    await servers.saveServer(await project('arena'), { address: 'arena.example.com', ...vanilla, region: 'asia', languages: ['en', 'ja'] })
    await servers.saveServer(await project('modded'), { address: 'modded.example.com', region: 'europe', packVersion: 'pack-1' })
    await servers.saveServer(await project('draft'), { address: 'draft.example.com', ...vanilla })
    expect((await project('survival')).game_versions).toEqual(['1.21', '1.21.4'])
    expect((await project('modded')).game_versions).toEqual(['1.20.1'])

    await expect(servers.saveServer(await project('survival'), { address: 'x' })).rejects.toMatchObject({ statusCode: 400 })
    await expect(servers.saveServer(await project('survival'), { address: 'a.com', gameVersions: ['1.21'], recommended: '1.8' })).rejects.toMatchObject({ statusCode: 400 })
    await expect(servers.saveServer(await project('survival'), { address: 'a.com', packVersion: 'hidden-1' })).rejects.toMatchObject({ statusCode: 400 })
    await expect(servers.saveServer(await project('pack'), { address: 'a.com' })).rejects.toMatchObject({ statusCode: 400 })
  })

  it('asks the public ones, not more often than every five minutes', async () => {
    const asked: string[] = []
    const ping = async (address: string) => {
      asked.push(address)
      if (address.startsWith('modded')) throw new Error('down')
      return { players: address.startsWith('arena') ? 40 : 7, max: 100, version: '1.21.4', motd: 'hi' }
    }
    expect(await servers.pingDueServers(ping)).toBe(3)
    expect(asked.sort()).toEqual(['arena.example.com', 'modded.example.com', 'survival.example.com'])
    expect(await servers.pingDueServers(ping)).toBe(0)

    const seen = await servers.serversOf([await project('arena'), await project('modded'), await project('pack')])
    expect([...seen.keys()]).toEqual(['arena', 'modded'])
    expect(seen.get('arena')).toMatchObject({ status: { online: true, players: 40, max: 100 }, pack: null, plays: 0 })
    expect(seen.get('modded')).toMatchObject({ status: { online: false }, pack: { slug: 'pack', number: '1.2', fileId: 'pack-file', loaders: ['fabric'] } })
  })

  it('filters and sorts them', async () => {
    expect(await ids({ sort: 'players' })).toEqual(['arena', 'survival', 'modded'])
    expect(await ids({ sort: 'players', serverStatus: ['online'] })).toEqual(['arena', 'survival'])
    expect(await ids({ serverStatus: ['offline'] })).toEqual(['modded'])
    expect((await ids({ serverStatus: ['online', 'offline'] })).length).toBe(3)
    expect((await ids({ regions: ['europe'] })).sort()).toEqual(['modded', 'survival'])
    expect(await ids({ notRegions: ['europe'] })).toEqual(['arena'])
    expect((await ids({ languages: ['pl', 'ja'] })).sort()).toEqual(['arena', 'survival'])
    expect(await ids({ serverKinds: ['modpack'] })).toEqual(['modded'])
    expect((await ids({ serverKinds: ['vanilla'] })).sort()).toEqual(['arena', 'survival'])
    expect(await ids({ gameVersions: ['1.20.1'] })).toEqual(['modded'])
  })

  it('takes any category of one heading but needs every heading', async () => {
    expect((await ids({ anyCategories: ['pvp', 'pve'] })).sort()).toEqual(['arena', 'modded', 'survival'])
    expect((await ids({ anyCategories: ['pvp', 'pve', 'smp'] })).sort()).toEqual(['modded', 'survival'])
  })

  it('calls a server offline only after three silent answers, and forgets that with a new address', async () => {
    const down = async () => { throw new Error('down') }
    for (const online of [true, true, false]) {
      await due()
      await servers.pingDueServers(down)
      expect((await servers.serversOf([await project('arena')])).get('arena')!.status!.online).toBe(online)
    }
    await servers.saveServer(await project('arena'), { address: 'new.example.com', region: 'asia' })
    expect((await servers.serversOf([await project('arena')])).get('arena')!.status).toBeNull()
  })

  it('counts a player once a day', async () => {
    const from = (remoteAddress: string) => ({ node: { req: { headers: {}, socket: { remoteAddress } } } }) as never
    const { recordPlay } = await import('../../server/utils/attribution')
    expect(await recordPlay(from('1.1.1.1'), 'survival')).toBe(true)
    expect(await recordPlay(from('1.1.1.1'), 'survival')).toBe(false)
    expect(await recordPlay(from('2.2.2.2'), 'survival')).toBe(true)
    expect((await servers.serversOf([await project('survival')])).get('survival')!.plays).toBe(2)
    expect((await ids({ sort: 'plays' }))[0]).toBe('survival')
  })

  describe('through the author routes', () => {
    let body: Record<string, unknown> = {}
    const call = async (path: string, slug = '') => {
      const handler = (await import(path)).default as (event: unknown) => Promise<{ project: { links: Record<string, string>, slug: string } }>
      return handler({ slug })
    }
    const edit = (slug: string, input: Record<string, unknown>) => {
      body = input
      return call('../../server/api/catalog/project/[slug].patch', slug)
    }
    const create = (input: Record<string, unknown>) => {
      body = { title: 'New one', authorship: true, ...input }
      return call('../../server/api/catalog/projects.post')
    }

    beforeAll(async () => {
      for (const [name, fn] of Object.entries({
        ...catalog, ...servers, ...await import('../../server/utils/catalog-present'), ...await import('../../shared/utils/links'),
        defineEventHandler: (fn: unknown) => fn, readBody: async () => body, setResponseStatus: () => {},
        requireCatalogAuthor: async () => ({ id: 'maker' }), rateLimit: () => {}, requireHeadroom: async () => {},
        editableProject: async (event: { slug: string }) => ({ project: await project(event.slug) }),
      })) vi.stubGlobal(name, fn)
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, status, license, links, created, updated) VALUES
        ('fresh', 'fresh', 'mod', 'maker', 'fresh', 'draft', NULL, '{}', 1, 1),
        ('licensed', 'licensed', 'mod', 'maker', 'licensed', 'draft', 'MIT', '{"source":"https://github.com/a/b"}', 1, 1)`)
    })

    it('saves links without a license, but not over one that needs its source', async () => {
      const links = { discord: 'https://discord.gg/abc' }
      expect((await edit('survival', { links })).project.links).toMatchObject(links)
      expect((await edit('fresh', { links })).project.links).toMatchObject(links)
      await expect(edit('licensed', { links })).rejects.toMatchObject({ statusCode: 400 })
      await expect(edit('fresh', { license: null })).rejects.toMatchObject({ statusCode: 400 })
    })

    it('creates a server with its address in one step, or nothing at all', async () => {
      const server = { address: 'one.example.com', region: 'europe', gameVersions: ['1.21.4'], recommended: '1.21.4' }
      await expect(create({ type: 'server', slug: 'one-step', server: { ...server, address: 'nope' } })).rejects.toMatchObject({ statusCode: 400 })
      expect(await catalog.projectBySlug('one-step')).toBeFalsy()

      await create({ type: 'server', slug: 'one-step', server })
      expect(await project('one-step')).toMatchObject({ type: 'server', game_versions: ['1.21.4'], meta: { server: { address: 'one.example.com' } } })
      await create({ type: 'mod', slug: 'just-a-mod', server })
      expect((await project('just-a-mod')).meta).toEqual({})
    })
  })
})
