import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testPostgres } from '../helpers/postgres'
import { writeZip } from '../../server/utils/zip'

vi.mock('../../server/utils/content-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../server/utils/content-store')>()
  return {
    ...actual,
    storeContent: vi.fn(async (bytes: Uint8Array, filename: string) => ({
      ...actual.hashContent(bytes, filename), key: `quarantine/test/${filename}`,
    })),
    moveContent: vi.fn(async () => true),
    contentStorage: () => null,
  }
})

vi.mock('../../server/utils/modgrade-feed', () => ({
  MODGRADE_MALWARE: 'modgrade_malware',
  modgradeIndex: async () => undefined,
  refuseModgradeMalware: async () => {},
}))
vi.mock('../../server/utils/scan-queue', () => ({
  findingDecisions: async () => new Map(),
}))

describe.runIf(process.env.SPECTRA_POSTGRES_TESTS === 'true')('editing a released server pack', () => {
  let postgres: Awaited<ReturnType<typeof testPostgres>>
  let edit: typeof import('../../server/utils/server-pack-edit')
  let store: typeof import('../../server/utils/content-store')
  const projectId = 'DemoPack'
  const versionId = 'DemoVers'
  const clientId = 'DemoFile'

  beforeAll(async () => {
    postgres = await testPostgres()
    await postgres.pool.query(`CREATE TABLE "user" (id TEXT PRIMARY KEY, username TEXT, name TEXT, image TEXT, role TEXT, banned BOOLEAN);
      CREATE TABLE notification (id TEXT PRIMARY KEY); CREATE TABLE organization (id TEXT PRIMARY KEY); CREATE TABLE member (id TEXT PRIMARY KEY)`)
    await (await import('../../server/utils/schema-catalog')).ensureCatalogSchema()
    edit = await import('../../server/utils/server-pack-edit')
    store = await import('../../server/utils/content-store')
    await postgres.pool.query('INSERT INTO "user" (id) VALUES ($1)', ['author'])
    await postgres.pool.query(
      `INSERT INTO project (id, slug, owner_id, type, status, title, created, updated, approved)
       VALUES ($1, 'pack', 'author', 'modpack', 'published', 'Pack', 1, 1, 1)`, [projectId])
    await postgres.pool.query(
      `INSERT INTO version (id, project_id, number, name, created) VALUES ($1, $2, '1.0', 'Pack', 1)`, [versionId, projectId])
    await postgres.pool.query(
      `INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary, object_key, created)
       VALUES ($1, $2, 'client.mrpack', 1, 'client1', 'client512', TRUE, 'content/client.mrpack', 1)`, [clientId, versionId])
  }, 60_000)

  beforeEach(async () => {
    await postgres.pool.query('DELETE FROM version_file WHERE is_server_pack AND version_id = $1', [versionId])
    vi.clearAllMocks()
  })

  afterAll(async () => { await postgres?.close() })

  const archive = (text: string, name = 'server.properties') => writeZip([{ name, data: Buffer.from(text) }])
  async function upload(bytes: Uint8Array, previous: string | null, filename = 'server.zip') {
    const scanned = await edit.checkServerPackEdit(projectId, filename, bytes)
    return await edit.updateVersionServerPack(projectId, versionId, previous, { ...scanned, bytes })
  }

  it('adds, replaces under the same name and removes only the server archive', async () => {
    const first = await upload(archive('motd=First'), null)
    expect(first).toMatchObject({ filename: 'server.zip', is_server_pack: true, is_primary: false, scan_verdict: 'clean' })
    const second = await upload(archive('motd=Second'), first!.id)
    expect(second?.id).not.toBe(first?.id)
    expect(await edit.currentServerPack(versionId)).toMatchObject({ id: second!.id })
    await edit.updateVersionServerPack(projectId, versionId, second!.id)
    const files = await postgres.pool.query('SELECT id FROM version_file WHERE version_id = $1', [versionId])
    expect(files.rows).toEqual([{ id: clientId }])
    expect((await postgres.pool.query('SELECT id, held FROM version WHERE project_id = $1', [projectId])).rows)
      .toEqual([{ id: versionId, held: false }])
  })

  it('keeps the previous file if the new scan flags the archive or storage fails', async () => {
    const first = await upload(archive('motd=First'), null)
    vi.mocked(store.storeContent).mockClear()
    await expect(upload(archive('inert test fixture', 'fixture.exe'), first!.id)).rejects.toMatchObject({ statusCode: 422 })
    expect(store.storeContent).not.toHaveBeenCalled()
    vi.mocked(store.moveContent).mockResolvedValueOnce(false)
    await expect(upload(archive('motd=Second'), first!.id)).rejects.toMatchObject({ statusCode: 503 })
    expect(await edit.currentServerPack(versionId)).toMatchObject({ id: first!.id })
  })

  it('does not overwrite or resurrect the archive after another edit', async () => {
    const first = await upload(archive('motd=First'), null)
    const second = await upload(archive('motd=Second'), first!.id)
    await expect(edit.updateVersionServerPack(projectId, versionId, first!.id)).rejects.toMatchObject({ statusCode: 409 })
    await edit.updateVersionServerPack(projectId, versionId, second!.id)
    await expect(upload(archive('motd=Late'), second!.id)).rejects.toMatchObject({ statusCode: 409 })
    expect(await edit.currentServerPack(versionId)).toBeUndefined()
  })
})
