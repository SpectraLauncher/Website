import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { BUILTIN_DECORATIONS } from '../../shared/utils/decorations'

const one = vi.fn()
const owned = vi.fn(async () => [] as string[])

describe('wardrobe options over HTTP', () => {
  const server = createServer()
  let base = ''
  beforeAll(async () => {
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    vi.stubGlobal('defineEventHandler', h3.defineEventHandler)
    vi.stubGlobal('readBody', h3.readBody)
    vi.stubGlobal('createError', h3.createError)
    vi.stubGlobal('requireDecorationsRead', async () => ({ id: 'player' }))
    vi.stubGlobal('requireUser', async () => ({ id: 'player' }))
    vi.stubGlobal('listDecorations', async () => BUILTIN_DECORATIONS)
    vi.stubGlobal('decorationCreator', async () => false)
    vi.stubGlobal('ownedDecorations', owned)
    vi.stubGlobal('rateLimit', () => {})
    vi.stubGlobal('one', one)
    const router = h3.createRouter()
    router.put('/wardrobe', (await import('../../server/api/catalog/decorations/wardrobe.put')).default)
    router.get('/wardrobe', (await import('../../server/api/catalog/decorations/wardrobe.get')).default)
    const app = h3.createApp()
    app.use(router)
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as any).port}`
  })
  beforeEach(() => { one.mockReset(); owned.mockReset().mockResolvedValue([]); vi.stubGlobal('listDecorations', async () => BUILTIN_DECORATIONS) })
  afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); vi.unstubAllGlobals() })
  const put = (body: unknown) => fetch(base + '/wardrobe', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

  it('refuses a paid decoration the account has not bought, and saves it once owned', async () => {
    vi.stubGlobal('listDecorations', async () => BUILTIN_DECORATIONS.map(item => item.id === 'moth_wings' ? { ...item, priceMinor: 299 } : item))
    one.mockImplementation(async (_sql?: string, params?: any[]) => params && { wear: params[1], revision: 1, settings: {} })
    expect((await put({ wear: ['moth_wings', 'wisp'], revision: 0 })).status).toBe(403)
    expect(one).not.toHaveBeenCalled()
    owned.mockResolvedValue(['moth_wings'])
    expect((await put({ wear: ['moth_wings', 'wisp'], revision: 0 })).status).toBe(200)
  })

  it('lists what the account owns with its wardrobe', async () => {
    owned.mockResolvedValue(['moth_wings'])
    one.mockResolvedValue(undefined)
    expect((await (await fetch(base + '/wardrobe')).json()).owned).toEqual(['moth_wings'])
  })

  it('saves validated options with the outfit', async () => {
    one.mockImplementation(async (_sql?: string, params?: any[]) => params && { wear: params[1], revision: 1, settings: JSON.parse(params[4]) })
    const response = await put({ wear: ['wisp', 'moth_wings'], revision: 0, settings: { wisp: { side: 'right' }, moth_wings: { colors: { wings: '#8868A1', pattern: '#00FF00' } } } })
    expect(response.status).toBe(200)
    expect(JSON.parse(one.mock.calls[0]![1][4])).toEqual({ wisp: { side: 'right' }, moth_wings: { colors: { pattern: '#00ff00' } } })
    expect((await response.json()).settings).toEqual({ wisp: { side: 'right' }, moth_wings: { colors: { pattern: '#00ff00' } } })
  })

  it('saves fitting height and refuses out-of-range values without writing', async () => {
    one.mockImplementation(async (_sql?: string, params?: any[]) => params && { wear: params[1], revision: 1, settings: JSON.parse(params[4]) })
    const saved = await put({ wear: ['moth_wings'], revision: 0, settings: { moth_wings: { height: -2.25 } } })
    expect(saved.status).toBe(200)
    expect((await saved.json()).settings).toEqual({ moth_wings: { height: -2.25 } })
    one.mockClear()
    expect((await put({ wear: ['moth_wings'], revision: 1, settings: { moth_wings: { height: 5 } } })).status).toBe(400)
    expect(one).not.toHaveBeenCalled()
  })

  it('saves Arms alongside all five existing slots and rejects two arm decorations', async () => {
    const arms = { id: 'bracelet', slot: 'arms', channels: [{ label: 'Band', default: '#ffffff' }] }
    vi.stubGlobal('listDecorations', async () => [...BUILTIN_DECORATIONS, arms, { ...arms, id: 'enchanted-arm' }])
    one.mockImplementation(async (_sql?: string, params?: any[]) => params && { wear: params[1], revision: 1, settings: JSON.parse(params[4]) })
    const wear = ['crystal_crown', 'moth_wings', 'bracelet', 'fox_tail', 'wisp', 'stardust_aura']
    const response = await put({ wear, revision: 0, settings: { bracelet: { colors: { color_0: '#ff0000' } } } })
    expect(response.status).toBe(200)
    expect((await response.json()).wear).toEqual(wear)
    expect((await put({ wear: ['bracelet', 'enchanted-arm'], revision: 1 })).status).toBe(400)
    expect(one).toHaveBeenCalledTimes(1)
  })

  it('wears a model aura with wings and particles, keeping one aura per outfit', async () => {
    const aura = { id: 'candles', slot: 'aura', channels: [{ label: 'Wax', default: '#ffffff' }] }
    const arm = { id: 'bracelet', slot: 'arms' }
    vi.stubGlobal('listDecorations', async () => [...BUILTIN_DECORATIONS, aura, { ...aura, id: 'runes' }, arm, { id: 'blub', slot: 'pet' }, { id: 'fire', slot: 'cape' }])
    one.mockImplementation(async (_sql?: string, params?: any[]) => params && { wear: params[1], revision: 1, settings: JSON.parse(params[4]) })
    const wear = ['crystal_crown', 'moth_wings', 'bracelet', 'fox_tail', 'wisp', 'stardust_aura', 'candles', 'blub', 'fire']
    const result = await put({ wear, revision: 0, settings: { candles: { height: 1 } } })
    expect(result.status).toBe(200)
    expect((await result.json()).wear).toEqual(wear)
    expect((await put({ wear: ['candles', 'runes'], revision: 1, settings: {} })).status).toBe(400)
    expect(one).toHaveBeenCalledTimes(1)
  })

  it.each([
    [{ wisp: { side: 'up' } }, /side/],
    [{ fox_tail: { outline: true } }, /wear/],
    [{ wisp: { colors: { glow: 'blue' } } }, /color/],
    [['wisp'], /object/],
  ])('rejects options the outfit cannot use', async (settings, message) => {
    const response = await put({ wear: ['wisp'], revision: 0, settings })
    expect(response.status).toBe(400)
    expect((await response.json()).statusMessage).toMatch(message)
    expect(one).not.toHaveBeenCalled()
  })

  it('keeps stored options when an older page saves without them', async () => {
    one.mockResolvedValue({ wear: ['wisp'], revision: 4, settings: { wisp: { side: 'right' } } })
    const response = await put({ wear: ['wisp'], revision: 3 })
    expect(response.status).toBe(200)
    expect(one.mock.calls[0]![1][4]).toBeNull()
    expect(one.mock.calls[0]![0]).toContain('WHEN $5::jsonb IS NULL THEN cosmetic_wardrobe.settings')
    expect((await response.json()).settings).toEqual({ wisp: { side: 'right' } })
  })

  it('keeps the options of decorations taken off and replaces those of decorations worn', async () => {
    one.mockResolvedValue({ wear: ['fox_tail'], revision: 5, settings: { fox_tail: { outline: true }, wisp: { side: 'right' } } })
    const response = await put({ wear: ['fox_tail'], revision: 4, settings: { fox_tail: { outline: true } } })
    expect(one.mock.calls[0]![0]).toContain('(cosmetic_wardrobe.settings - $2::text[]) || $5::jsonb')
    expect((await response.json()).settings).toEqual({ fox_tail: { outline: true }, wisp: { side: 'right' } })
  })

  it('still refuses a stale revision', async () => {
    one.mockResolvedValue(undefined)
    expect((await put({ wear: [], revision: 2, settings: {} })).status).toBe(409)
  })

  it('reads saves from before options and drops options that no longer apply', async () => {
    one.mockResolvedValueOnce({ wear: ['fox_tail'], revision: 2, updated: 1, settings: {} }).mockResolvedValueOnce({ mcUsername: null })
    expect(await (await fetch(base + '/wardrobe')).json()).toMatchObject({ wear: ['fox_tail'], settings: {}, revision: 2 })
    one.mockResolvedValueOnce({ wear: ['wisp'], revision: 3, updated: 1, settings: { wisp: { side: 'behind' }, fox_tail: { outline: true } } }).mockResolvedValueOnce({ mcUsername: null })
    expect((await (await fetch(base + '/wardrobe')).json()).settings).toEqual({ fox_tail: { outline: true } })
    one.mockResolvedValueOnce(undefined).mockResolvedValueOnce({ mcUsername: null })
    expect(await (await fetch(base + '/wardrobe')).json()).toMatchObject({ wear: [], settings: {}, revision: 0 })
  })
})
