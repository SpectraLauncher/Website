import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as types from '../../shared/utils/catalog-types'
import { testPostgres } from '../helpers/postgres'

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('catalog filters', () => {
  let pool: pg.Pool
  let close = async () => {}
  let catalog: typeof import('../../server/utils/catalog')

  const ids = async (query: Parameters<typeof catalog.listProjects>[0]) =>
    (await catalog.listProjects({ type: 'mod', ...query })).hits.map(row => row.id).sort()

  beforeAll(async () => {
    ({ pool, close } = await testPostgres())
    const db = await import('../../server/utils/db')
    for (const [name, fn] of Object.entries({ ...types, ...db })) vi.stubGlobal(name, fn)
    await pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    catalog = await import('../../server/utils/catalog')

    await pool.query(`INSERT INTO "user"(id, username) VALUES ('maker', 'maker')`)
    const project = (id: string, fields: { loaders: string[], categories: string[], license: string | null, disclosures?: object, type?: string }) =>
      pool.query(`INSERT INTO project (id, slug, type, owner_id, title, summary, description, status, loaders, categories, license, disclosures, created, updated)
        VALUES ($1, $1, $6, 'maker', $1, 's', 'd', 'published', $2, $3, $4, $5, 1, 1)`,
      [id, fields.loaders, fields.categories, fields.license, fields.disclosures ?? {}, fields.type ?? 'mod'])
    await project('lib', { loaders: ['fabric'], categories: ['library'], license: 'MIT' })
    await project('fab', { loaders: ['fabric'], categories: ['magic', '16x'], license: 'ARR', disclosures: { ai_content: { note: '', options: [], lock: 'open' } } })
    await project('frg', { loaders: ['forge'], categories: ['magic', '32x'], license: null })
    await project('pack', { type: 'modpack', loaders: ['fabric'], categories: [], license: 'MIT' })
    await project('both', { type: 'plugin', loaders: ['paper', 'fabric'], categories: ['social'], license: 'ARR' })
    await pool.query(`INSERT INTO version (id, project_id, number, name, channel, created, held) VALUES
      ('v-lib', 'lib', '1', '1', 'release', 1, FALSE), ('v-fab', 'fab', '1', '1', 'release', 1, FALSE),
      ('v-frg', 'frg', '1', '1', 'release', 1, FALSE), ('v-pack', 'pack', '1', '1', 'release', 1, FALSE),
      ('v-pack-held', 'pack', '2', '2', 'release', 2, TRUE)`)
    await pool.query(`INSERT INTO version_dependency (id, version_id, kind, project_id, depends_on) VALUES
      ('d1', 'v-fab', 'required', 'lib', NULL), ('d2', 'v-frg', 'required', NULL, 'v-lib'),
      ('d3', 'v-pack', 'required', 'lib', NULL), ('d4', 'v-pack-held', 'required', 'fab', NULL)`)
  }, 60_000)

  afterAll(async () => {
    vi.unstubAllGlobals()
    await close()
  })

  it('lists a plugin carrying a mod loader among mods, but never a modpack', async () => {
    expect(await ids({})).toEqual(['both', 'fab', 'frg', 'lib'])
    expect(await ids({ type: 'modpack' })).toEqual(['pack'])
    expect((await catalog.catalogFacets('mod')).loaders).toEqual(expect.arrayContaining([{ value: 'fabric', count: 3 }]))
  })

  it('leaves out excluded loaders and categories', async () => {
    expect(await ids({ notLoaders: ['forge'] })).toEqual(['both', 'fab', 'lib'])
    expect(await ids({ notCategories: ['library', 'social'] })).toEqual(['fab', 'frg'])
  })

  it('matches any of the picked resolutions', async () => {
    expect(await ids({ anyCategories: ['16x', '32x'] })).toEqual(['fab', 'frg'])
  })

  it('finds what depends on a project, by project or by one of its versions', async () => {
    expect(await ids({ dependsOn: ['lib'] })).toEqual(['fab', 'frg'])
    expect(await ids({ dependsOn: ['lib', 'fab'] })).toEqual([])
    expect(await ids({ type: undefined, dependsOn: ['lib'] })).toEqual(['fab', 'frg', 'pack'])
    expect(await ids({ type: 'modpack', dependsOn: ['lib'] })).toEqual(['pack'])
    expect(await ids({ type: 'modpack', dependsOn: ['fab'] })).toEqual([])
  })

  it('splits open source from the rest, unlicensed included', async () => {
    expect(await ids({ openSource: true })).toEqual(['lib'])
    expect(await ids({ openSource: false })).toEqual(['both', 'fab', 'frg'])
  })

  it('leaves out projects carrying an excluded disclosure', async () => {
    expect(await ids({ notDisclosures: ['ai_content'] })).toEqual(['both', 'frg', 'lib'])
  })

  it('only filters into ModGrade results with a verified link and a mirrored public version', async () => {
    await pool.query(`INSERT INTO modrinth_link (modrinth_id, project_id, created)
      VALUES ('AbcDE123', 'lib', 1), ('AbcDE456', 'fab', 1), ('AbcDE789', 'frg', 1)`)
    await pool.query(`INSERT INTO modrinth_version (version_id, modrinth_id, created)
      VALUES ('v-lib', 'RelA1234', 1), ('v-frg', 'RelB1234', 1)`)
    const originalFetch = globalThis.fetch
    const fetchProjects = vi.fn(async () => Response.json({
      results: [
        { query: 'modrinth:AbcDE789', found: true, project: { modrinth_id: 'AbcDE789', security: 'warning', url: 'https://modgrade.com/minecraft/mods/frg' } },
        { query: 'modrinth:AbcDE123', found: true, project: { modrinth_id: 'AbcDE123', security: 'passed', url: 'https://modgrade.com/minecraft/mods/lib' } },
      ],
    }))
    vi.stubGlobal('fetch', fetchProjects)
    try {
      const { modgradePassedProjects } = await import('../../server/utils/project-insights')
      const passed = await modgradePassedProjects()
      expect(fetchProjects).toHaveBeenCalledWith(
        'https://modgrade.com/api/v1/projects?modrinth=AbcDE123,AbcDE789', expect.anything())
      expect([...passed]).toEqual([['lib', 'https://modgrade.com/minecraft/mods/lib']])
      expect(await ids({ projectIds: [...passed.keys()] })).toEqual(['lib'])
      expect(await ids({ projectIds: [] })).toEqual([])
    }
    finally { vi.stubGlobal('fetch', originalFetch) }
  })
})
