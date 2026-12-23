import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { BUILTIN_DECORATIONS } from '../../shared/utils/decorations'

const one = vi.fn()
const query = vi.fn()
const exec = vi.fn()

describe('saved outfits over HTTP', () => {
  const server = createServer()
  let base = ''
  beforeAll(async () => {
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    for (const name of ['defineEventHandler', 'readBody', 'createError', 'getRouterParam']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('requireDecorationsRead', async () => {})
    vi.stubGlobal('requireUser', async (event: any) => {
      const id = h3.getHeader(event, 'x-user')
      if (!id) throw h3.createError({ statusCode: 401 })
      return { id }
    })
    vi.stubGlobal('listDecorations', async () => BUILTIN_DECORATIONS)
    vi.stubGlobal('rateLimit', () => {})
    vi.stubGlobal('one', one)
    vi.stubGlobal('q', query)
    vi.stubGlobal('exec', exec)
    const router = h3.createRouter()
    router.get('/outfits', (await import('../../server/api/catalog/decorations/outfits/index.get')).default)
    router.put('/outfits/:id', (await import('../../server/api/catalog/decorations/outfits/[id].put')).default)
    router.delete('/outfits/:id', (await import('../../server/api/catalog/decorations/outfits/[id].delete')).default)
    const app = h3.createApp()
    app.use(router)
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as any).port}/outfits`
  })
  beforeEach(() => { one.mockReset(); query.mockReset(); exec.mockReset() })
  afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); vi.unstubAllGlobals() })
  const call = (method: string, path = '', body?: unknown, user = 'player') => fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(user ? { 'x-user': user } : {}) }, body: body === undefined ? undefined : JSON.stringify(body),
  })

  it('needs an account', async () => {
    for (const [method, path] of [['GET', ''], ['PUT', '/a'], ['DELETE', '/a']] as const) expect((await call(method, path, method === 'PUT' ? {} : undefined, '')).status).toBe(401)
    expect(one).not.toHaveBeenCalled()
    expect(exec).not.toHaveBeenCalled()
  })

  it('reads and deletes only the outfits of whoever asks', async () => {
    query.mockResolvedValue([{ id: 'a', name: 'Winter', wear: ['wisp'], settings: {} }])
    expect((await (await call('GET')).json()).outfits).toHaveLength(1)
    expect(query.mock.calls[0]![1]).toEqual(['player'])
    expect((await call('DELETE', '/a')).status).toBe(200)
    expect(exec.mock.calls[0]![1]).toEqual(['player', 'a'])
  })

  it('saves an outfit with the options its decorations have, keeping one that is gone', async () => {
    one.mockImplementation(async (_sql: string, params: any[]) => ({ id: params[1], name: params[2], wear: params[3], settings: JSON.parse(params[4]) }))
    const response = await call('PUT', '/a-1', { name: ' Winter ', wear: ['wisp', 'gone'], settings: { wisp: { side: 'right' }, moth_wings: { height: 99 }, gone: { height: 1 }, fox_tail: { outline: true } } })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ id: 'a-1', name: 'Winter', wear: ['wisp', 'gone'], settings: { wisp: { side: 'right' } } })
    expect(one.mock.calls[0]![1][0]).toBe('player')
  })

  it.each([
    [{ name: '', wear: ['wisp'] }],
    [{ name: 'x'.repeat(41), wear: ['wisp'] }],
    [{ name: 'Winter', wear: [] }],
    [{ name: 'Winter', wear: 'wisp' }],
    [{ name: 'Winter', wear: ['wisp', 'wisp'] }],
    [{ name: 'Winter', wear: ['<b>'] }],
    [{ name: 'Winter', wear: Array.from({ length: 40 }, (_, n) => `d${n}`) }],
  ])('refuses %j', async (body) => {
    expect((await call('PUT', '/a', body)).status).toBe(400)
    expect(one).not.toHaveBeenCalled()
  })

  it('says when the account has no room for another', async () => {
    one.mockResolvedValue(undefined)
    expect((await call('PUT', '/a', { name: 'Winter', wear: ['wisp'] })).status).toBe(409)
  })
})
