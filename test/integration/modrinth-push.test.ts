import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as roles from '../../shared/utils/staff-roles'
import * as types from '../../shared/utils/catalog-types'
import { testPostgres } from '../helpers/postgres'

// Resource packs are open only on the dev server, and this suite has to run without one.
vi.mock('../../shared/utils/catalog-types', async (original) => {
  const real = await original<typeof import('../../shared/utils/catalog-types')>()
  return { ...real, ACTIVE_TYPES: real.PROJECT_TYPES, isActiveType: real.isProjectType }
})
const contents = new Map<string, Uint8Array>()
vi.mock('../../server/utils/content-store', () => ({ readContent: async (key: string) => contents.get(key) ?? null }))

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('publishing a version on Modrinth', () => {
  let pool: pg.Pool
  let close = async () => {}
  let push: typeof import('../../server/utils/modrinth-push')
  let catalog: typeof import('../../server/utils/catalog')
  const http = globalThis.fetch
  const sent: Array<{ url: string, authorization: string, data: Record<string, any>, files: Array<[string, string, string]> }> = []
  let answer = () => new Response(JSON.stringify({ id: `NEW${sent.length}` }))

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...roles, ...types, ...db })) vi.stubGlobal(name, fn)
    vi.stubGlobal('createError', h3.createError)
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      const form = init.body as FormData
      const files: Array<[string, string, string]> = []
      for (const [name, value] of form.entries()) {
        if (typeof value !== 'string') files.push([name, (value as File).name, await (value as File).text()])
      }
      sent.push({ url, authorization: (init.headers as Record<string, string>).authorization!, data: JSON.parse(String(form.get('data'))), files })
      return answer()
    }))

    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY, slug TEXT); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    await pool.query(`INSERT INTO "user"(id, username) VALUES ('author', 'author')`)
    push = await import('../../server/utils/modrinth-push')
    catalog = await import('../../server/utils/catalog')
  }, 60_000)

  afterAll(async () => {
    vi.unstubAllGlobals()
    globalThis.fetch = http
    await close()
  })

  let n = 0
  let numbers = 0
  let project: Awaited<ReturnType<typeof catalog.projectByIdOrSlug>>
  const addProject = async (id: string, modrinth?: string) => {
    await pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, meta, created, updated)
      VALUES ($1, $1, 'resourcepack', 'author', 'Pack', 's', 'd', 'published', '{}', 1, 1)`, [id])
    if (modrinth) await pool.query('INSERT INTO modrinth_link (modrinth_id, project_id, created) VALUES ($1, $2, 1)', [modrinth, id])
  }
  const addVersion = async (projectId: string, held = false, verdict: string | null = 'clean') => {
    const id = `${projectId}-v${Math.random().toString(36).slice(2, 8)}`
    await pool.query(`INSERT INTO version (id, project_id, number, name, changelog, channel, game_versions, loaders, meta, created, held)
      VALUES ($1, $2, $4, '', 'Fixes', 'beta', '{1.21.1}', '{}', '{}', 1, $3)`, [id, projectId, held, numbers++ ? `1.2.${numbers}` : '1.2.0'])
    for (const [i, primary] of [false, true].entries()) {
      const body = `${id}-${i}`
      const sha = createHash('sha512').update(body).digest('hex')
      contents.set(`key-${id}-${i}`, new TextEncoder().encode(body))
      await pool.query(`INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary, object_key, created, scan_verdict)
        VALUES ($1, $2, $3, 1, 'x', $4, $5, $6, 1, $7)`, [`${id}-f${i}`, id, `pack-${i}.zip`, sha, primary, `key-${id}-${i}`, verdict])
    }
    return id
  }

  beforeEach(async () => {
    sent.length = 0
    numbers = 0
    answer = () => new Response(JSON.stringify({ id: `NEW${n}` }))
    await addProject(`p${++n}`, `MR${n}`)
    project = await catalog.projectByIdOrSlug(`p${n}`)
  })

  it('sends the version with its files, primary first, and remembers where it went', async () => {
    const version = await addVersion(project!.id)
    expect(await push.pushVersion(project!, version, 'mro_token')).toEqual({
      id: `NEW${n}`, url: `https://modrinth.com/project/MR${n}/version/NEW${n}`, skippedDependencies: 0,
    })
    expect(sent).toHaveLength(1)
    expect(sent[0]!.url).toBe('https://api.modrinth.com/v2/version')
    expect(sent[0]!.authorization).toBe('mro_token')
    expect(sent[0]!.data).toEqual({
      project_id: `MR${n}`, name: '1.2.0', version_number: '1.2.0', changelog: 'Fixes', version_type: 'beta',
      game_versions: ['1.21.1'], loaders: ['minecraft'], dependencies: [], featured: false,
      file_parts: ['file-0', 'file-1'], primary_file: 'file-0',
    })
    expect(sent[0]!.files).toEqual([['file-0', 'pack-1.zip', `${version}-1`], ['file-1', 'pack-0.zip', `${version}-0`]])
    expect((await push.modrinthStateOf(project!.id))?.versions).toEqual({ [version]: `https://modrinth.com/project/MR${n}/version/NEW${n}` })

    await expect(push.pushVersion(project!, version, 'mro_token')).rejects.toMatchObject({ statusCode: 409 })
    expect(sent).toHaveLength(1)
  })

  it('names dependencies by their Modrinth ids and counts the ones Modrinth does not know', async () => {
    const version = await addVersion(project!.id)
    await addProject(`dep${n}`, `MRDEP${n}`)
    const depVersion = await addVersion(`dep${n}`)
    await pool.query(`INSERT INTO modrinth_version (version_id, modrinth_id, created) VALUES ($1, $2, 1)`, [depVersion, `MRDEPV${n}`])
    await addProject(`local${n}`)
    await pool.query(`INSERT INTO version_dependency (id, version_id, kind, project_id, depends_on, external) VALUES
      ($1 || '-a', $1, 'required', NULL, $2, NULL),
      ($1 || '-b', $1, 'optional', NULL, NULL, '{"source":"modrinth","projectId":"EXT","versionId":"EXTV"}'),
      ($1 || '-c', $1, 'optional', $3, NULL, NULL),
      ($1 || '-d', $1, 'incompatible', NULL, NULL, '{"source":"curseforge","projectId":"1"}')`, [version, depVersion, `local${n}`])

    const result = await push.pushVersion(project!, version, 'mro_token')
    expect(result.skippedDependencies).toBe(2)
    expect(sent[0]!.data.dependencies).toEqual(expect.arrayContaining([
      { project_id: `MRDEP${n}`, version_id: `MRDEPV${n}`, dependency_type: 'required' },
      { project_id: 'EXT', version_id: 'EXTV', dependency_type: 'optional' },
    ]))
    expect(sent[0]!.data.dependencies).toHaveLength(2)
  })

  it('refuses a project that is not linked, and a version that is held or failed its scan', async () => {
    await addProject(`unlinked${n}`)
    const unlinked = await catalog.projectByIdOrSlug(`unlinked${n}`)
    await expect(push.pushVersion(unlinked!, await addVersion(`unlinked${n}`), 't')).rejects.toMatchObject({ statusCode: 409 })
    await expect(push.pushVersion(project!, await addVersion(project!.id, true), 't')).rejects.toMatchObject({ statusCode: 404 })
    await expect(push.pushVersion(project!, await addVersion(project!.id, false, 'flagged'), 't')).rejects.toMatchObject({ statusCode: 409 })
    await expect(push.pushVersion(unlinked!, await addVersion(project!.id), 't')).rejects.toMatchObject({ statusCode: 409 })
    expect(sent).toHaveLength(0)
  })

  it('lets the author try again after Modrinth said no, and asks for a fresh link on 401', async () => {
    const version = await addVersion(project!.id)
    answer = () => new Response(JSON.stringify({ error: 'invalid_input', description: 'unknown game version' }), { status: 400 })
    await expect(push.pushVersion(project!, version, 't')).rejects.toMatchObject({ statusCode: 422, statusMessage: 'Modrinth refused it: unknown game version' })
    answer = () => new Response('', { status: 401 })
    await expect(push.pushVersion(project!, version, 't')).rejects.toMatchObject({ statusCode: 409 })
    answer = () => new Response(JSON.stringify({ id: 'LATER' }))
    await expect(push.pushVersion(project!, version, 't')).resolves.toMatchObject({ id: 'LATER' })
  })
})
