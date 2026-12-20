import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { runtimeConfig } from '../setup/globals'
import { canModerate, isAdmin } from '../../shared/utils/staff-roles'
import { requireDecorationsRead } from '../../server/utils/decorations-gate'
import { requireDecorationCreator, requireDecorationAdmin, decorationCreator } from '../../server/utils/decoration-catalog'

vi.mock('../../server/utils/db', () => ({ one: vi.fn(async () => undefined), q: vi.fn(async () => []), usePool: vi.fn() }))

describe('decoration routes over HTTP', () => {
  const server = createServer()
  let base = ''
  const paths = ['/gate', '/', '/creator', '/publish', '/status', '/wardrobe', '/assets/wisp/geometry.json', '/files/' + 'a'.repeat(128) + '/texture.png', '/renders/' + 'a'.repeat(128) + '/primary.png', '/admin/creators', '/files/' + 'a'.repeat(128) + '/preview-skin.png', '/admin/bundles', '/admin/all', '/sets/x/primary.png']
  beforeAll(async () => {
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    const optionalUser = async (event: any) => h3.getHeader(event, 'x-test-user') ? { id: 'ordinary', role: null } : null
    vi.stubGlobal('defineEventHandler', h3.defineEventHandler)
    vi.stubGlobal('getHeader', h3.getHeader)
    vi.stubGlobal('readRawBody', h3.readRawBody)
    vi.stubGlobal('verifyPaddleSignature', (await import('../../server/utils/decoration-shop')).verifyPaddleSignature)
    vi.stubGlobal('optionalUser', optionalUser)
    vi.stubGlobal('canModerate', canModerate)
    vi.stubGlobal('isAdmin', isAdmin)
    vi.stubGlobal('catalogIsPublic', () => (runtimeConfig.public as any).catalogPublic === true)
    vi.stubGlobal('requireDecorationsRead', requireDecorationsRead)
    vi.stubGlobal('requireDecorationCreator', requireDecorationCreator)
    vi.stubGlobal('requireDecorationAdmin', requireDecorationAdmin)
    vi.stubGlobal('decorationCreator', decorationCreator)
    const handlers = [
      (await import('../../server/api/catalog/decorations/gate.get')).default,
      (await import('../../server/api/catalog/decorations/index.get')).default,
      (await import('../../server/api/catalog/decorations/creator.get')).default,
      (await import('../../server/api/catalog/decorations/publish.post')).default,
      (await import('../../server/api/catalog/decorations/status.post')).default,
      (await import('../../server/api/catalog/decorations/wardrobe.get')).default,
      (await import('../../server/api/catalog/decorations/assets/[id]/[name].get')).default,
      (await import('../../server/api/catalog/decorations/files/[hash]/[name].get')).default,
      (await import('../../server/api/catalog/decorations/renders/[hash]/[view].get')).default,
      (await import('../../server/api/admin/decorations/creators.get')).default,
      (await import('../../server/api/catalog/decorations/files/[hash]/[name].get')).default,
      (await import('../../server/api/admin/decorations/bundles.get')).default,
      (await import('../../server/api/admin/decorations/index.get')).default,
      (await import('../../server/api/catalog/decorations/sets/[id]/[view].get')).default,
    ]
    const router = h3.createRouter()
    handlers.forEach((handler, index) => router.use(paths[index], handler))
    router.use('/assets/wisp/channels.json', handlers[6]!)
    router.get('/versions/:id', (await import('../../server/api/catalog/decorations/[id]/versions.get')).default)
    router.post('/versions/:id', (await import('../../server/api/catalog/decorations/[id]/versions.post')).default)
    router.put('/wardrobe-save', (await import('../../server/api/catalog/decorations/wardrobe.put')).default)
    router.post('/admin/creators-save', (await import('../../server/api/admin/decorations/creators.post')).default)
    router.post('/admin/bundles-save', (await import('../../server/api/admin/decorations/bundles.post')).default)
    router.post('/admin/bundles-order', (await import('../../server/api/admin/decorations/bundles/order.post')).default)
    router.delete('/admin/bundles/:id', (await import('../../server/api/admin/decorations/bundles/[id].delete')).default)
    router.post('/admin/tags', (await import('../../server/api/admin/decorations/tags.post')).default)
    router.post('/admin/price', (await import('../../server/api/admin/decorations/price.post')).default)
    router.post('/checkout', (await import('../../server/api/catalog/decorations/checkout.post')).default)
    router.post('/payments/paddle', (await import('../../server/api/payments/paddle.post')).default)
    const app = h3.createApp({ onError: (error: any) => { error.statusCode ||= 500 } })
    app.use(router)
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as any).port}`
  })
  afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); (runtimeConfig.public as any).catalogPublic = false; vi.unstubAllGlobals() })
  for (const viewer of ['anonymous', 'ordinary']) it(`hides every new endpoint from ${viewer} while closed`, async () => {
    ;(runtimeConfig.public as any).catalogPublic = false
    const headers = viewer === 'ordinary' ? { 'x-test-user': 'ordinary' } : {}
    for (const path of [...paths, '/assets/wisp/channels.json']) expect((await fetch(base + path, { headers })).status, path).toBe(404)
    for (const method of ['GET','POST']) expect((await fetch(base + '/versions/wisp', { method, headers })).status).toBe(404)
    expect((await fetch(base + '/wardrobe-save', { method: 'PUT', headers })).status).toBe(404)
    expect((await fetch(base + '/admin/creators-save', { method: 'POST', headers })).status).toBe(404)
    for (const [method, path] of [['POST', '/admin/bundles-save'], ['POST', '/admin/bundles-order'], ['DELETE', '/admin/bundles/x'], ['POST', '/admin/tags'], ['POST', '/admin/price'], ['POST', '/checkout'], ['POST', '/payments/paddle']]) expect((await fetch(base + path, { method, headers })).status, path).toBe(404)
  })
  it('opening the catalog does not grant publishing or creator management', async () => {
    ;(runtimeConfig.public as any).catalogPublic = true
    expect((await fetch(base + '/gate')).status).toBe(200)
    for (const path of ['/creator', '/publish', '/status', '/admin/creators', '/admin/all']) expect((await fetch(base + path, { headers: { 'x-test-user': 'ordinary' } })).status, path).toBe(404)
  })
})
