import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { capeUploadKey, cleanupDeletedCapes, storeCapeUpload } from '../../server/utils/decoration-capes'
import { closeAccount } from '../../server/utils/account-closure'
import { deleteAccount } from '../../server/utils/account'
import { sweepOrphans } from '../../server/utils/images'

const database = vi.hoisted(() => ({ q: vi.fn(), one: vi.fn(), exec: vi.fn() }))
const storage = vi.hoisted(() => ({ useR2: vi.fn(), r2Put: vi.fn(), r2Delete: vi.fn(), r2ObjectUrl: vi.fn() }))
const queue = vi.hoisted(() => ({ enqueue: vi.fn() }))
vi.mock('../../server/utils/db', () => database)
vi.mock('../../server/utils/r2', () => storage)
vi.mock('../../server/utils/queue', () => queue)
vi.mock('../../server/utils/chat', () => ({ leaveAllChats: vi.fn() }))
vi.mock('../../server/utils/launcher-cloud-sync', () => ({ deleteLauncherCloudObjects: vi.fn() }))

const objects = new Map<string, Buffer>(), registry = new Map<string, { object_key: string, context: string, subject_id: string }>()
const deleted = new Set<string>()
const png = readFileSync('creator-examples/capes/custom_cape/texture.png').toString('base64')

beforeEach(() => {
  objects.clear(); registry.clear(); deleted.clear(); vi.clearAllMocks()
  storage.useR2.mockReturnValue({ bucket: 'test-only' })
  storage.r2Put.mockImplementation(async (_cfg: unknown, key: string, content: Buffer) => objects.set(key, content))
  storage.r2Delete.mockImplementation(async (_cfg: unknown, key: string) => { objects.delete(key); return true })
  database.exec.mockImplementation(async (sql: string, values: any[]) => {
    if (sql.includes('INSERT INTO stored_image')) registry.set(values[1], { object_key: values[1], context: values[2], subject_id: values[4] })
    if (sql.includes('DELETE FROM stored_image')) registry.delete(values[0])
    if (sql.includes('DELETE FROM "user"')) deleted.add(values[0])
  })
  database.q.mockImplementation(async (sql: string, values: any[]) => {
    if (sql.includes('FROM stored_image i')) return [...registry.values()].filter(row => deleted.has(row.subject_id))
    if (sql.includes('FROM stored_image WHERE')) return [...registry.values()].filter(row => row.subject_id === values[0] && row.object_key.startsWith(`users/${encodeURIComponent(values[0])}/capes/`))
    return []
  })
})

describe('cape images after account removal', () => {
  it.each([['self-service closure', closeAccount], ['administrator deletion', deleteAccount]] as const)('removes only the account’s R2 cape folder during %s', async (_label, remove) => {
    const mine = await storeCapeUpload('player-a', png), theirs = await storeCapeUpload('player-b', png)
    expect(objects.has(capeUploadKey('player-a', mine.hash))).toBe(true)
    expect(objects.has(capeUploadKey('player-b', theirs.hash))).toBe(true)
    await remove('player-a')
    expect(objects.has(capeUploadKey('player-a', mine.hash))).toBe(false)
    expect(objects.has(capeUploadKey('player-b', theirs.hash))).toBe(true)
    expect(queue.enqueue).toHaveBeenCalledWith('cape-cleanup')
    expect(await sweepOrphans()).toBe(1)
    expect(registry.has(capeUploadKey('player-a', mine.hash))).toBe(false)
    expect(registry.has(capeUploadKey('player-b', theirs.hash))).toBe(true)
  })

  it('keeps failed R2 deletions registered and signals the queue to retry them', async () => {
    const image = await storeCapeUpload('player', png), key = capeUploadKey('player', image.hash)
    storage.r2Delete.mockResolvedValue(false)
    await closeAccount('player')
    expect(objects.has(key)).toBe(true)
    await expect(sweepOrphans()).rejects.toThrow('cleanup will retry')
    expect(registry.has(key)).toBe(true)
    storage.r2Delete.mockImplementation(async (_cfg: unknown, object: string) => { objects.delete(object); return true })
    expect(await sweepOrphans()).toBe(1)
    expect(objects.has(key)).toBe(false)
    expect(registry.has(key)).toBe(false)
  })

  it('keeps an object tracked if a metadata write fails, so later account cleanup still finds it', async () => {
    database.q.mockRejectedValueOnce(new Error('database offline'))
    await expect(storeCapeUpload('player', png)).rejects.toThrow('database offline')
    expect(objects.size).toBe(1)
    expect(registry.size).toBe(1)
    deleted.add('player')
    expect(await sweepOrphans()).toBe(1)
    expect(objects.size).toBe(0)
  })

  it('keeps uploaded image bytes out of the cape metadata table', async () => {
    await storeCapeUpload('player', png)
    const [sql, values] = database.q.mock.calls[0]!
    expect(sql).toContain('object_key')
    expect(sql).not.toContain('content')
    expect(values.some((value: unknown) => Buffer.isBuffer(value))).toBe(false)
    const schema = readFileSync('server/utils/schema-decorations.ts', 'utf8').split('CREATE TABLE IF NOT EXISTS cosmetic_cape_upload')[1]!
    expect(schema).toContain('ON DELETE CASCADE')
    expect(schema).not.toContain('BYTEA')
  })
  it('limits automatic cleanup to exact cape paths of deleted accounts', async () => {
    const image = await storeCapeUpload('deleted-player', png)
    deleted.add('deleted-player')
    database.q.mockResolvedValueOnce([
      { object_key: capeUploadKey('deleted-player', image.hash), subject_id: 'deleted-player' },
      { object_key: `avatars/deleted-player.png`, subject_id: 'deleted-player' },
      { object_key: `shares/deleted-player/modpack.zip`, subject_id: 'deleted-player' },
      { object_key: capeUploadKey('someone-else', image.hash), subject_id: 'deleted-player' },
    ])
    expect(await cleanupDeletedCapes()).toBe(1)
    expect(storage.r2Delete).toHaveBeenCalledTimes(1)
    const query = database.q.mock.calls.at(-1)![0]
    expect(query).toContain('NOT EXISTS (SELECT 1 FROM "user"')
    expect(query).toContain("i.context = 'user'")
    expect(query).not.toContain('shares')
  })
})
