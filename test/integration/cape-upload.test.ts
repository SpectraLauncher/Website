import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { requireDecorationsRead } from '../../server/utils/decorations-gate'
import { decorationBody } from '../../server/utils/decoration-body'
import { capeMetadata } from '../../server/utils/decoration-capes'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'

const database = vi.hoisted(() => ({ q: vi.fn(), one: vi.fn() }))
const storage = vi.hoisted(() => ({ useR2: vi.fn(), r2Put: vi.fn(), r2Delete: vi.fn(), r2ObjectUrl: (_cfg: any, key: string) => 'https://r2.test/' + key }))
const registry = vi.hoisted(() => ({ recordImage: vi.fn(), forgetImage: vi.fn() }))
vi.mock('../../server/utils/db', () => database)
vi.mock('../../server/utils/r2', () => storage)
vi.mock('../../server/utils/images', () => registry)
const images = new Map<string, { object_key: string }>(), objects = new Map<string, Buffer>()
const source = { 'cape.json': JSON.parse(readFileSync('creator-examples/capes/custom_cape/cape.json', 'utf8')), 'texture.png': readFileSync('creator-examples/capes/custom_cape/texture.png').toString('base64') }

describe('custom cape uploads over HTTP', () => {
  const server = createServer()
  let base = '', publicCatalog = false, bundle: Awaited<ReturnType<typeof validateDecorationBundle>>
  const userFor = (event: any) => { const id = event.node.req.headers['x-user']; return id ? { id, role: id === 'admin' ? 'admin' : 'user' } : null }
  beforeAll(async () => {
    const require = createRequire(import.meta.url), h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    for (const name of ['defineEventHandler', 'readBody', 'getHeader', 'getRouterParam', 'setHeader', 'createError'] as const) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('optionalUser', async (event: any) => userFor(event))
    vi.stubGlobal('catalogIsPublic', () => publicCatalog)
    vi.stubGlobal('canModerate', (user: any) => user?.role === 'admin')
    vi.stubGlobal('isAdmin', (user: any) => user?.role === 'admin')
    vi.stubGlobal('requireDecorationsRead', requireDecorationsRead)
    vi.stubGlobal('requireUser', async (event: any) => { const user = userFor(event); if (!user) throw h3.createError({ statusCode: 401 }); return user })
    vi.stubGlobal('rateLimit', () => {})
    vi.stubGlobal('decorationBody', decorationBody)
    vi.stubGlobal('one', database.one)
    bundle = await validateDecorationBundle({ format: 1, slot: 'cloak', files: source })
    vi.stubGlobal('listDecorations', async () => [{ id: 'custom', slot: 'cloak', cape: capeMetadata(bundle.bundle.files) }, { id: 'spectra', slot: 'cloak', cape: { custom: false, presets: [{ id: 'spectra', label: 'Spectra', width: 352, height: 272 }] } }, { id: 'lights', slot: 'cape' }])
    const router = h3.createRouter()
    router.post('/capes', (await import('../../server/api/catalog/decorations/capes/index.post')).default)
    router.get('/capes/:hash/texture.png', (await import('../../server/api/catalog/decorations/capes/[hash]/texture.png.get')).default)
    router.get('/files/:hash/:name', (await import('../../server/api/catalog/decorations/files/[hash]/[name].get')).default)
    router.put('/wardrobe', (await import('../../server/api/catalog/decorations/wardrobe.put')).default)
    const app = h3.createApp(); app.use(router); server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as any).port}`
  })
  beforeEach(() => {
    images.clear(); objects.clear(); publicCatalog = false; database.q.mockReset(); database.one.mockReset(); storage.r2Put.mockReset(); registry.recordImage.mockReset()
    storage.useR2.mockReturnValue({ client: { fetch: async (url: string) => { const content = objects.get(url.replace('https://r2.test/', '')); return new Response(content ?? null, { status: content ? 200 : 404 }) } } })
    storage.r2Put.mockImplementation(async (_cfg: any, key: string, content: Buffer) => { objects.set(key, content) })
    database.q.mockImplementation(async (_sql: string, values: any[]) => { images.set(values[0] + ':' + values[1], { object_key: values[2] }); return [] })
    database.one.mockImplementation(async (sql: string, values: any[]) => {
      if (sql.includes('COUNT(*)')) return { n: values[1].filter((hash: string) => images.has(values[0] + ':' + hash)).length }
      if (sql.includes('cosmetic_cape_upload')) return images.get(values[0] + ':' + values[1]) ?? null
      if (sql.includes('cosmetic_blob')) return { content: bundle.content }
      if (sql.includes('INSERT INTO cosmetic_wardrobe')) return { wear: values[1], revision: 1, settings: JSON.parse(values[4]) }
    })
  })
  afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); vi.unstubAllGlobals() })
  const request = (path: string, method: string, body?: unknown, user?: string) => fetch(base + path, { method, headers: { ...(user ? { 'x-user': user } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })

  it.each([undefined, 'player'])('hides upload, private-image and preset routes from %s while the catalog is closed', async user => {
    for (const [path, method, body] of [['/capes', 'POST', { image: source['texture.png'] }], [`/capes/${'a'.repeat(128)}/texture.png`, 'GET'], [`/files/${bundle.sha512}/cape-forest.png`, 'GET']] as const) expect((await request(path, method, body, user)).status).toBe(404)
    expect(database.q).not.toHaveBeenCalled(); expect(database.one).not.toHaveBeenCalled()
  })

  it('requires an account to store a crop when the catalog is open', async () => {
    publicCatalog = true
    expect((await request('/capes', 'POST', { image: source['texture.png'] })).status).toBe(401)
    expect(database.q).not.toHaveBeenCalled()
  })

  it('stores the PNG without quality loss, reads it only for its owner and saves it alongside an overlay', async () => {
    publicCatalog = true
    const uploaded = await request('/capes', 'POST', { image: source['texture.png'] }, 'player')
    expect(uploaded.status).toBe(200)
    const { hash, width, height } = await uploaded.json()
    expect([width, height]).toEqual([22, 17])
    expect(storage.r2Put).toHaveBeenCalledWith(expect.anything(), `users/player/capes/${hash}.png`, Buffer.from(source['texture.png'], 'base64'), 'image/png', 'private, no-store')
    expect(database.q.mock.calls[0]![1][2]).toBe(`users/player/capes/${hash}.png`)
    expect(registry.recordImage).toHaveBeenCalledWith(expect.objectContaining({ context: 'user', ownerId: 'player', subjectId: 'player' }))
    const image = await request(`/capes/${hash}/texture.png`, 'GET', undefined, 'player')
    expect(image.status).toBe(200)
    expect(Buffer.from(await image.arrayBuffer()).toString('base64')).toBe(source['texture.png'])
    expect(image.headers.get('cache-control')).toBe('private, no-store')
    expect((await request(`/capes/${hash}/texture.png`, 'GET', undefined, 'another-player')).status).toBe(404)
    const saved = await request('/wardrobe', 'PUT', { wear: ['custom', 'lights'], revision: 0, settings: { custom: { cape: 'upload:' + hash } } }, 'player')
    expect(saved.status).toBe(200)
    expect((await saved.json()).settings).toEqual({ custom: { cape: 'upload:' + hash } })
    expect((await request('/wardrobe', 'PUT', { wear: ['custom'], revision: 0, settings: { custom: { cape: 'upload:' + hash } } }, 'another-player')).status).toBe(400)
    expect((await request('/wardrobe', 'PUT', { wear: ['spectra'], revision: 0, settings: { spectra: { cape: 'upload:' + hash } } }, 'player')).status).toBe(400)
    expect((await request('/wardrobe', 'PUT', { wear: ['custom', 'spectra'], revision: 0 }, 'player')).status).toBe(400)
  })

  it('rejects malformed, oversized and non-cape images before storing them', async () => {
    expect((await request('/capes', 'POST', { image: 'not-png' }, 'admin')).status).toBe(400)
    expect((await request('/capes', 'POST', { image: 'A'.repeat(6_000_001) }, 'admin')).status).toBe(413)
    expect(database.q).not.toHaveBeenCalled()
  })

  it('serves exactly the chosen immutable preset and rejects missing preset names', async () => {
    const selected = await request(`/files/${bundle.sha512}/cape-moon.png`, 'GET', undefined, 'admin')
    expect(selected.status).toBe(200)
    expect(Buffer.from(await selected.arrayBuffer()).toString('base64')).toBe(source['cape.json'].presets.find((preset: any) => preset.id === 'moon').texture)
    expect((await request(`/files/${bundle.sha512}/cape-missing.png`, 'GET', undefined, 'admin')).status).toBe(404)
  })

  it('refuses to fall back to database blobs when R2 is missing or fails', async () => {
    storage.useR2.mockReturnValue(null)
    expect((await request('/capes', 'POST', { image: source['texture.png'] }, 'admin')).status).toBe(501)
    expect(database.q).not.toHaveBeenCalled()
    storage.useR2.mockReturnValue({ client: {} })
    storage.r2Put.mockRejectedValue(new Error('storage offline'))
    expect((await request('/capes', 'POST', { image: source['texture.png'] }, 'admin')).status).toBe(502)
    expect(database.q).not.toHaveBeenCalled()
  })
})
