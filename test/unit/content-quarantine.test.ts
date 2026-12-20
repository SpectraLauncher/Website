import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.BETTER_AUTH_SECRET ||= 'quarantine-test'

const objects = new Map<string, { size: number, cache?: string, bucket?: string }>()
const quarantine = vi.hoisted(() => ({ configured: true }))
vi.mock('../../server/utils/r2', () => ({
  useR2: () => ({ accountId: 'a', bucket: 'b', publicUrl: 'https://cdn.example', client: {} }),
  useQuarantineR2: () => quarantine.configured ? { bucket: 'private' } : null,
  r2Size: async ({ bucket }: { bucket: string }, key: string) => {
    const object = objects.get(key)
    return object?.bucket === bucket ? object.size : null
  },
  r2Put: async ({ bucket }: { bucket: string }, key: string, body: Uint8Array, _type: string, cache?: string) => {
    objects.set(key, { size: body.byteLength, cache, bucket })
  },
  r2Delete: async () => true,
  r2SignedGet: async () => 'signed',
  r2ObjectUrl: () => '',
}))

const store = await import('../../server/utils/content-store')

beforeEach(() => {
  objects.clear()
  quarantine.configured = true
})

describe('kwarantanna', () => {
  it('nowy plik trafia pod nazwe, ktorej nie da sie wyliczyc z hasha, i bez publicznego cache', async () => {
    const body = new TextEncoder().encode('fresh mod')
    const stored = await store.storeContent(body, 'mod.jar')
    expect(stored.key).toBe(store.quarantineKey(stored.sha512, 'mod.jar'))
    expect(stored.key).not.toContain(stored.sha512)
    expect(objects.get(stored.key)!.bucket).toBe('private')
    expect(objects.get(stored.key)!.cache).toBe('private, no-store')
    expect(objects.has(store.contentKey(stored.sha512, 'mod.jar'))).toBe(false)
  })

  it('odrzuca nowy plik, jeżeli prywatny bucket jest niedostępny', async () => {
    quarantine.configured = false
    await expect(store.storeContent(new TextEncoder().encode('fresh mod'), 'mod.jar'))
      .rejects.toMatchObject({ statusCode: 501 })
    expect(objects.size).toBe(0)
  })

  it('nie daje publicznego adresu plikowi w kwarantannie', () => {
    expect(store.publicContentUrl(store.quarantineKey('ab'.repeat(64), 'mod.jar'))).toBeNull()
    expect(store.publicContentUrl(store.contentKey('ab'.repeat(64), 'mod.jar'))).toBe(`https://cdn.example/content/ab/${'ab'.repeat(64)}/mod.jar`)
  })

  it('bajty juz publiczne zostaja tam, gdzie sa', async () => {
    const body = new TextEncoder().encode('old mod')
    const { sha512 } = store.hashContent(body, 'mod.jar')
    objects.set(store.contentKey(sha512, 'mod.jar'), { size: body.byteLength, bucket: 'b' })
    expect((await store.storeContent(body, 'mod.jar')).key).toBe(store.contentKey(sha512, 'mod.jar'))
    expect(await store.locateContent(sha512, 'mod.jar', body.byteLength)).toBe(store.contentKey(sha512, 'mod.jar'))
  })

  it('odnajduje plik w kwarantannie, ale nie pod zlym rozmiarem', async () => {
    const body = new TextEncoder().encode('fresh mod')
    const stored = await store.storeContent(body, 'mod.jar')
    expect(await store.locateContent(stored.sha512, 'mod.jar', stored.size)).toBe(stored.key)
    expect(await store.locateContent(stored.sha512, 'mod.jar', stored.size + 1)).toBeNull()
  })
})
