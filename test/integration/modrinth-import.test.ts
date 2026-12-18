import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import * as types from '../../shared/utils/catalog-types'
import * as reportShapes from '../../shared/utils/reports'
import { testPostgres } from '../helpers/postgres'

process.env.BETTER_AUTH_SECRET ||= 'import-test'

const published = vi.fn(async (_project: unknown, _user: string, _input: unknown, _files: unknown) => ({ version: { id: `v-${published.mock.calls.length}` } }))
const enqueued = vi.fn(async () => {})
// Mods are open only on the dev server, and this suite has to run without one.
vi.mock('../../shared/utils/catalog-types', async (original) => {
  const real = await original<typeof import('../../shared/utils/catalog-types')>()
  return { ...real, ACTIVE_TYPES: real.PROJECT_TYPES, isActiveType: real.isProjectType }
})
vi.mock('../../server/utils/publish-version', () => ({ publishVersion: published }))
vi.mock('../../server/utils/queue', () => ({ enqueue: enqueued }))
vi.mock('../../server/utils/account-limits', () => ({ requireHeadroom: async () => {} }))
vi.mock('../../server/utils/organization', () => ({ orgStanding: async () => null }))
vi.mock('../../server/utils/catalog-images', () => ({ saveProjectImage: async (_: unknown, o: { key: string }) => `https://r2/${o.key}` }))
vi.mock('../../server/utils/catalog-analyze', () => ({
  analyzeUpload: async () => ({ gameVersions: ['1.21.1'], loaders: [], meta: { from: 'file' } }),
}))
vi.mock('../../server/utils/content-store', () => ({
  MAX_CONTENT_BYTES: 100 * 1024 * 1024,
  storeContent: async (body: Uint8Array, filename: string) => ({
    filename, size: body.length, sha1: 'x',
    sha512: createHash('sha512').update(body).digest('hex'), key: `quarantine/${filename}`,
  }),
}))

const sha512 = (text: string) => createHash('sha512').update(text).digest('hex')

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('importing from Modrinth', () => {
  let pool: pg.Pool
  let close = async () => {}
  let importer: typeof import('../../server/utils/modrinth-import')
  const http = globalThis.fetch
  let api: Record<string, unknown> = {}
  let cdn: Record<string, string> = {}

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...types, ...reportShapes, ...db })) vi.stubGlobal(name, fn)
    vi.stubGlobal('createError', h3.createError)
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL) => {
      const url = String(input)
      if (url.startsWith('https://cdn.modrinth.com/')) return url in cdn ? new Response(cdn[url]) : new Response('', { status: 404 })
      const path = url.replace('https://api.modrinth.com', '')
      return path in api ? new Response(JSON.stringify(api[path])) : new Response('', { status: 404 })
    }))

    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY, slug TEXT); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    await pool.query(`INSERT INTO "user"(id, username) VALUES ('author', 'author'), ('copier', 'copier')`)
    importer = await import('../../server/utils/modrinth-import')
  }, 60_000)

  afterAll(async () => {
    vi.unstubAllGlobals()
    globalThis.fetch = http
    await close()
  })

  let n = 0
  let id = ''
  const remote = (over: Record<string, unknown> = {}) => ({
    id, slug: `thing${n}`, title: 'Thing', description: 'Does things', body: '# Thing', project_type: 'mod', status: 'approved',
    categories: ['technology', 'not-ours'], loaders: ['fabric'], game_versions: ['1.21.1'], team: `T${n}`,
    license: { id: 'MIT' }, icon_url: `https://cdn.modrinth.com/data/${id}/icon.png`, organization: null,
    source_url: 'https://github.com/a/b', issues_url: null, wiki_url: null, discord_url: null, gallery: [], versions: ['V1'], ...over,
  })
  const version = (number: string, body: string, date = '2026-01-01T00:00:00Z') => ({
    id: `V${number}`, name: number, version_number: number, changelog: 'notes', version_type: 'release', loaders: ['fabric'],
    game_versions: ['1.20'], date_published: date, dependencies: [],
    files: [{ url: `https://cdn.modrinth.com/data/${id}/versions/${number}/thing.jar`, filename: 'thing.jar', primary: true, size: body.length, hashes: { sha1: 'x', sha512: sha512(body) } }],
  })

  beforeEach(() => {
    id = `MR${++n}`
    published.mockClear()
    api = {
      '/v2/user': { id: 'mr-author', username: 'author' },
      [`/v2/project/${id}`]: remote(),
      [`/v3/teams?ids=${encodeURIComponent(JSON.stringify([`T${n}`]))}`]: [[{ user: { id: 'mr-author' }, is_owner: true }]],
      [`/v2/project/${id}/version`]: [version('1.0.0', `jar-${n}`)],
    }
    cdn = { [`https://cdn.modrinth.com/data/${id}/icon.png`]: 'png', [`https://cdn.modrinth.com/data/${id}/versions/1.0.0/thing.jar`]: `jar-${n}` }
  })

  const run = () => importer.importProject({ id: 'author' }, 'mro_token', id)
  const local = async () => (await pool.query(`SELECT p.* FROM modrinth_link l JOIN project p ON p.id = l.project_id WHERE l.modrinth_id = $1`, [id])).rows[0]

  it('brings the owner\'s project over with what fits here, and finds it again next time', async () => {
    const { result, versions, projectId } = await run()
    expect(result).toEqual({ id, status: 'imported', path: `/mod/thing${n}` })
    const row = await local()
    expect(row).toMatchObject({ id: projectId, owner_id: 'author', type: 'mod', title: 'Thing', summary: 'Does things', license: 'MIT', categories: ['technology'], icon: `https://r2/catalog/icons/${projectId}.webp` })
    expect(row.links).toEqual({ source: 'https://github.com/a/b' })
    expect(versions).toHaveLength(1)
    expect((await run()).result).toMatchObject({ status: 'already', path: `/mod/thing${n}` })
  })

  it('refuses somebody who is only on the team, and creates nothing', async () => {
    api[`/v3/teams?ids=${encodeURIComponent(JSON.stringify([`T${n}`]))}`] = [[{ user: { id: 'mr-author' }, is_owner: false }]]
    expect((await run()).result).toMatchObject({ status: 'refused' })
    expect(await local()).toBeUndefined()
  })

  it('takes another slug when this one is taken here', async () => {
    await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
      VALUES ($1, $2, 'mod', 'copier', 'Other', 's', 'd', 'published', '{}', 1, 1)`, [`other${n}`, `thing${n}`])
    expect((await run()).result).toMatchObject({ status: 'imported', path: `/mod/thing${n}-2` })
  })

  describe('when the same files are already here', () => {
    const copy = async (owner: string) => {
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
        VALUES ($1, $1, 'mod', $2, 'Copy', 's', 'd', 'published', '{}', 1, 1)`, [`copy${n}`, owner])
      await pool.query(`INSERT INTO version (id, project_id, number, name, channel, meta, created) VALUES ($1, $1, '1', '1', 'release', '{}', 1)`, [`copy${n}`])
      await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary, object_key, created)
        VALUES ($1, $1, 'thing.jar', 1, 'x', $2, TRUE, 'k', 1)`, [`copy${n}`, sha512(`jar-${n}`)])
    }

    it('files a proven ownership claim for an admin when somebody else published them', async () => {
      await copy('copier')
      expect((await run()).result).toEqual({ id, status: 'claimed', path: `/mod/copy${n}` })
      const report = (await pool.query(`SELECT reason, reporter_id, claim_found, claim_url FROM report WHERE item_id = $1`, [`copy${n}`])).rows[0]
      expect(report).toEqual({ reason: 'ownership', reporter_id: 'author', claim_found: true, claim_url: `https://modrinth.com/project/thing${n}` })
      expect(await local()).toBeUndefined()
    })

    it('just links them when they are the importer\'s own', async () => {
      await copy('author')
      expect((await run()).result).toMatchObject({ status: 'linked', path: `/mod/copy${n}` })
      expect((await local()).id).toBe(`copy${n}`)
    })
  })

  describe('linking a project made here', () => {
    let match: typeof import('../../server/utils/modrinth-match')
    let catalog: typeof import('../../server/utils/catalog')
    beforeAll(async () => {
      match = await import('../../server/utils/modrinth-match')
      catalog = await import('../../server/utils/catalog')
    })
    beforeEach(() => {
      api[`/v3/user/mr-author/all-projects`] = { projects: [{ id }], organizations: [] }
      api[`/v3/user/mr-author/collections`] = []
      api[`/v2/projects?ids=${encodeURIComponent(JSON.stringify([id]))}`] = [remote()]
    })
    const made = async (over: Partial<{ title: string, summary: string, links: string, categories: string, license: string | null }> = {}) => {
      const row = { title: 'THING', summary: '', links: '{"discord":"https://discord.gg/mine"}', categories: '{}', license: 'MIT', ...over }
      await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated, links, categories, license)
        VALUES ($1, $1, 'mod', 'author', $2, $3, 'Written here', 'draft', '{}', 1, 1, $4, $5, $6)`, [`here${n}`, row.title, row.summary, row.links, row.categories, row.license])
      return (await catalog.projectByIdOrSlug(`here${n}`))!
    }

    it('finds the author\'s project of the same name and offers only what is empty here', async () => {
      const project = await made()
      expect(await match.findMatch(project, 'mro_token')).toEqual({
        id, slug: `thing${n}`, title: 'Thing', icon: `https://cdn.modrinth.com/data/${id}/icon.png`, url: `https://modrinth.com/project/thing${n}`,
        fills: ['summary', 'icon', 'links', 'categories'],
      })
    })

    it('links it and fills the gaps without touching what the author wrote', async () => {
      const project = await made()
      expect(await match.linkExisting(project, 'author', 'mro_token', id)).toEqual({ filled: ['summary', 'icon', 'links', 'categories'], path: `/mod/here${n}` })
      const row = (await catalog.projectByIdOrSlug(`here${n}`))!
      expect(row).toMatchObject({ title: 'THING', summary: 'Does things', description: 'Written here', categories: ['technology'], license: 'MIT', icon: `https://r2/catalog/icons/here${n}.webp` })
      expect(row.links).toEqual({ source: 'https://github.com/a/b', discord: 'https://discord.gg/mine' })
      expect((await local()).id).toBe(`here${n}`)
      expect(await match.findMatch(row, 'mro_token')).toBeNull()
      await expect(match.linkExisting(row, 'author', 'mro_token', id)).rejects.toMatchObject({ statusCode: 409 })
    })

    it('offers nothing for another name, and refuses a project its caller does not own there', async () => {
      expect(await match.findMatch(await made({ title: 'Something else' }), 'mro_token')).toBeNull()
      api[`/v3/teams?ids=${encodeURIComponent(JSON.stringify([`T${n}`]))}`] = [[{ user: { id: 'mr-author' }, is_owner: false }]]
      await expect(match.linkExisting(await catalog.projectByIdOrSlug(`here${n}`) as never, 'author', 'mro_token', id)).rejects.toMatchObject({ statusCode: 403 })
      expect(await local()).toBeUndefined()
    })
  })

  describe('collections', () => {
    beforeEach(() => {
      api[`/v3/collection/C${n}`] = { id: `C${n}`, user: 'mr-author', name: 'Tech', description: 'Mods I like', icon_url: null, status: 'listed', projects: [id, `X${n}`] }
      api[`/v2/projects?ids=${encodeURIComponent(JSON.stringify([id, `X${n}`]))}`] = [remote(), { ...remote(), id: `X${n}`, slug: `elsewhere${n}`, title: 'Elsewhere', description: 'Not here' }]
    })
    const collect = () => importer.importCollection({ id: 'author' }, 'mro_token', `C${n}`)

    it('keeps what is here and points at Modrinth for the rest, until that is imported too', async () => {
      const { projectId } = await run()
      await pool.query(`UPDATE project SET status = 'published' WHERE id = $1`, [projectId])
      const result = await collect()
      expect(result).toMatchObject({ status: 'imported', local: 1, external: 1 })
      const collection = (result as { path: string }).path.split('/').pop()!
      const { collectionProjects, collectionExternals } = await import('../../server/utils/collections')
      expect((await collectionProjects(collection, true)).map(p => p.id)).toEqual([projectId])
      expect(await collectionExternals(collection)).toEqual([{ id: `X${n}`, title: 'Elsewhere', summary: 'Not here', icon: `https://cdn.modrinth.com/data/${id}/icon.png`, url: `https://modrinth.com/project/elsewhere${n}` }])

      const other = (await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
        VALUES ($1, $1, 'mod', 'copier', 'Elsewhere', 's', 'd', 'published', '{}', 1, 1) RETURNING id`, [`elsewhere${n}`])).rows[0].id
      await pool.query(`INSERT INTO modrinth_link (modrinth_id, project_id, created) VALUES ($1, $2, 1)`, [`X${n}`, other])
      expect((await collectionProjects(collection, true)).map(p => p.id).sort()).toEqual([projectId, other].sort())
      expect(await collectionExternals(collection)).toEqual([])
      expect((await collect()).status).toBe('already')
    })

    it('refuses somebody else\'s collection', async () => {
      api[`/v3/collection/C${n}`] = { ...api[`/v3/collection/C${n}`] as object, user: 'mr-friend' }
      expect(await collect()).toMatchObject({ status: 'refused' })
    })
  })

  describe('versions', () => {
    it('takes the newest twenty, oldest first, or everything when asked', () => {
      const many = Array.from({ length: 25 }, (_, i) => version(`1.${i}`, 'x', `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`))
      expect(importer.chooseVersions(many as never, false).map(v => v.version_number)).toEqual(Array.from({ length: 20 }, (_, i) => `1.${i + 5}`))
      expect(importer.chooseVersions(many as never, true)).toHaveLength(25)
    })

    it('downloads the file, believes the file over Modrinth, and does not make the same version twice', async () => {
      const { projectId, versions } = await run()
      api[`/v2/project/${id}/version`] = versions
      published.mockImplementationOnce(async () => {
        await pool.query(`INSERT INTO version (id, project_id, number, name, channel, meta, created) VALUES ($1, $2, '0', '0', 'release', '{}', 1)`, [`v-made${n}`, projectId])
        return { version: { id: `v-made${n}` } }
      })
      await importer.importVersion(projectId!, 'author', versions![0] as never)
      expect(published).toHaveBeenCalledTimes(1)
      const [, user, input, files] = published.mock.calls[0]!
      expect(user).toBe('author')
      expect(input).toMatchObject({ number: '1.0.0', channel: 'release', gameVersions: ['1.21.1'], loaders: ['fabric'], meta: { from: 'file' } })
      expect(files).toEqual([expect.objectContaining({ filename: 'thing.jar', primary: true, sha512: sha512(`jar-${n}`) })])
      expect((await pool.query('SELECT modrinth_id FROM modrinth_version WHERE version_id = $1', [`v-made${n}`])).rows).toEqual([{ modrinth_id: 'V1.0.0' }])

      await pool.query(`INSERT INTO version (id, project_id, number, name, channel, meta, created) VALUES ('v-dup${n}', $1, '1.0.0', '1', 'release', '{}', 1)`, [projectId])
      await importer.importVersion(projectId!, 'author', versions![0] as never)
      expect(published).toHaveBeenCalledTimes(1)
    })

    it('refuses a file whose bytes are not the ones Modrinth published', async () => {
      const { projectId, versions } = await run()
      cdn[`https://cdn.modrinth.com/data/${id}/versions/1.0.0/thing.jar`] = 'tampered'
      await expect(importer.importVersion(projectId!, 'author', versions![0] as never)).rejects.toThrow('does not match')
      expect(published).not.toHaveBeenCalled()
    })

    it('fetches nothing from outside Modrinth\'s CDN', async () => {
      const { projectId, versions } = await run()
      const evil = { ...versions![0], files: [{ ...versions![0]!.files[0], url: 'https://evil.example/thing.jar' }] }
      await expect(importer.importVersion(projectId!, 'author', evil as never)).rejects.toMatchObject({ statusCode: 400 })
    })
  })
})
