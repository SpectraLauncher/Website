import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cosmeticsPostgres } from '../helpers/cosmetics-postgres'
import { BUILTIN_DECORATIONS } from '../../shared/utils/decorations'
import { ensureBuiltinDecorations } from '../../server/utils/decoration-catalog'
import { updateBuiltinWisp, WISP_ASSET_REVISION } from '../../server/utils/decoration-builtin-update'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'

const database = vi.hoisted(() => ({ pool: null as import('pg').Pool | null }))
vi.mock('../../server/utils/db', () => ({
  one: async (sql: string, params: unknown[]) => (await database.pool!.query(sql, params)).rows[0],
  q: async (sql: string, params: unknown[]) => (await database.pool!.query(sql, params)).rows,
  usePool: () => database.pool!,
}))
const root = 'server/assets/cosmetics/wisp/'
const names = ['geometry.json','animations.json','channels.json','texture.png','emissive.png']
const files = Object.fromEntries(names.map(name => [name, name.endsWith('.png') ? readFileSync(root + name).toString('base64') : JSON.parse(readFileSync(root + name, 'utf8'))]))

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('published Wisp asset replacement', () => {
  let postgres: Awaited<ReturnType<typeof cosmeticsPostgres>>
  let originalHash: string
  beforeAll(async () => {
    postgres = await cosmeticsPostgres(); database.pool = postgres.pool
    await postgres.pool.query(`ALTER TABLE project ADD COLUMN slug TEXT, ADD COLUMN meta JSONB NOT NULL DEFAULT '{}', ADD COLUMN updated BIGINT DEFAULT 0;
      ALTER TABLE version ADD COLUMN number TEXT, ADD COLUMN name TEXT, ADD COLUMN channel TEXT, ADD COLUMN meta JSONB;
      ALTER TABLE version_file ADD COLUMN filename TEXT, ADD COLUMN size INTEGER, ADD COLUMN sha1 TEXT, ADD COLUMN object_key TEXT, ADD COLUMN created BIGINT;
      ALTER TABLE cosmetic_blob ADD COLUMN created BIGINT;`)
    vi.stubGlobal('useStorage', () => ({ getItemRaw: async (name: string) => readFileSync('server/assets/cosmetics/' + name) }))
  })
  beforeEach(async () => {
    await postgres.pool.query('DELETE FROM version_file; DELETE FROM version; DELETE FROM cosmetic_blob; DELETE FROM project; DELETE FROM cosmetic_wardrobe')
    for (const item of BUILTIN_DECORATIONS) await postgres.pool.query('INSERT INTO project (id,slug,type,status,meta) VALUES ($1,$2,\'cosmetic\',\'published\',$3)', ['project-' + item.id, item.slug, { builtinId: item.id, priceMinor: 599, currency: 'EUR', tags: ['featured'], customNote: 'keep' }])
    const source = 'tools/assets/wisp/'
    const old = await validateDecorationBundle({ format: 1, slot: 'companion', files: {
      'geometry.json': JSON.parse(readFileSync(source + 'original-geometry.json', 'utf8')),
      'animations.json': files['animations.json'],
      'texture.png': readFileSync(source + 'original-texture.png').toString('base64'),
      'emissive.png': readFileSync(source + 'original-emissive.png').toString('base64'),
    } })
    originalHash = old.sha512
    await postgres.pool.query('INSERT INTO cosmetic_blob (sha512,content) VALUES ($1,$2)', [old.sha512, old.content])
    await postgres.pool.query('INSERT INTO version (id,project_id,created,number) VALUES (\'old-version\',\'project-wisp\',1,\'1.0.0\')')
    await postgres.pool.query('INSERT INTO version_file (id,version_id,sha512) VALUES (\'old-file\',\'old-version\',$1)', [old.sha512])
    await postgres.pool.query('INSERT INTO cosmetic_wardrobe (user_id,wear,settings) VALUES (\'game-test-admin\',$1,$2)', [['wisp'], { wisp: { colors: { glow: '#ff8800' }, side: 'right' } }])
  })
  afterAll(async () => { await postgres?.close(); vi.unstubAllGlobals() })

  it('updates an already complete catalog in place, keeping prices, project IDs, outfits and the old immutable file', async () => {
    await ensureBuiltinDecorations()
    const { rows } = await postgres.pool.query('SELECT id,meta,status FROM project WHERE id = \'project-wisp\'')
    expect(rows[0]).toMatchObject({ id: 'project-wisp', status: 'published', meta: { priceMinor: 599, currency: 'EUR', tags: ['featured'], customNote: 'keep', builtinAssetRevision: WISP_ASSET_REVISION, channels: files['channels.json'] } })
    const latest = (await postgres.pool.query('SELECT b.content,f.sha512 FROM version v JOIN version_file f ON f.version_id=v.id JOIN cosmetic_blob b ON b.sha512=f.sha512 WHERE v.project_id=\'project-wisp\' ORDER BY v.created DESC LIMIT 1')).rows[0]
    expect(latest.sha512).not.toBe(originalHash)
    expect(JSON.parse(latest.content.toString()).files).toEqual(files)
    expect((await postgres.pool.query('SELECT sha512 FROM cosmetic_blob WHERE sha512=$1', [originalHash])).rowCount).toBe(1)
    expect((await postgres.pool.query('SELECT wear,settings FROM cosmetic_wardrobe')).rows[0]).toEqual({ wear: ['wisp'], settings: { wisp: { colors: { glow: '#ff8800' }, side: 'right' } } })
    expect((await postgres.pool.query('SELECT COUNT(*)::int AS n FROM project')).rows[0].n).toBe(6)
  })

  it('adds only one new version across concurrent and repeated updates', async () => {
    await Promise.all(Array.from({ length: 3 }, () => updateBuiltinWisp('project-wisp', files)))
    await ensureBuiltinDecorations()
    await ensureBuiltinDecorations()
    expect((await postgres.pool.query('SELECT COUNT(*)::int AS n FROM version WHERE project_id=\'project-wisp\'')).rows[0].n).toBe(2)
  })

  it('rolls back a broken replacement without losing the published version', async () => {
    await expect(updateBuiltinWisp('project-wisp', { ...files, 'texture.png': 'broken' })).rejects.toThrow()
    expect((await postgres.pool.query('SELECT COUNT(*)::int AS n FROM version')).rows[0].n).toBe(1)
    expect((await postgres.pool.query('SELECT meta FROM project WHERE id=\'project-wisp\'')).rows[0].meta.builtinAssetRevision).toBeUndefined()
    expect((await postgres.pool.query('SELECT sha512 FROM version_file')).rows[0].sha512).toBe(originalHash)
  })
  it('leaves a manually uploaded built-in version in place', async () => {
    await postgres.pool.query("UPDATE project SET meta=meta || '{\"builtinAssetsCustom\":true}'::jsonb WHERE id='project-wisp'")
    await ensureBuiltinDecorations()
    await updateBuiltinWisp('project-wisp', files)
    expect((await postgres.pool.query('SELECT COUNT(*)::int AS n FROM version')).rows[0].n).toBe(1)
    expect((await postgres.pool.query('SELECT sha512 FROM version_file')).rows[0].sha512).toBe(originalHash)
  })
})
