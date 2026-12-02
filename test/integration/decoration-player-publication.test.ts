import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_DECORATION_PLAYER } from '../../shared/utils/decoration-player'
import { publishDecoration, listDecorations } from '../../server/utils/decoration-catalog'
import { decorationBody } from '../../server/utils/decoration-body'
import { decorationPlayerSnapshot } from '../../server/utils/decoration-player'
import { one, q, usePool } from '../../server/utils/db'

vi.mock('../../server/utils/db', () => ({ one: vi.fn(), q: vi.fn(), usePool: vi.fn() }))
vi.mock('../../server/utils/decoration-player', () => ({ decorationPlayerSnapshot: vi.fn() }))
const skin = readFileSync('public' + DEFAULT_DECORATION_PLAYER.skin)
const files = Object.fromEntries(readdirSync('server/assets/cosmetics/fox_tail').filter(name => !name.startsWith('triggers')).map(name => [name, name.endsWith('.png') ? readFileSync('server/assets/cosmetics/fox_tail/' + name).toString('base64') : JSON.parse(readFileSync('server/assets/cosmetics/fox_tail/' + name, 'utf8'))]))

describe('publishing a decoration with a catalog player over HTTP', () => {
  const server = createServer()
  const blobs = new Map<string, Buffer>()
  const query = vi.fn()
  let base = ''
  let project: any
  beforeAll(async () => {
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    for (const name of ['defineEventHandler', 'setResponseStatus', 'setHeader', 'getHeader', 'getRouterParam', 'createError']) vi.stubGlobal(name, h3[name])
    vi.stubGlobal('requireDecorationCreator', async () => ({ id: 'creator', role: 'admin' }))
    vi.stubGlobal('requireDecorationsRead', async () => ({ id: 'creator', role: 'admin' }))
    vi.stubGlobal('isAdmin', () => true)
    vi.stubGlobal('rateLimit', () => {})
    vi.stubGlobal('publishDecoration', publishDecoration)
    vi.stubGlobal('decorationBody', decorationBody)
    vi.stubGlobal('one', one)
    const app = h3.createApp()
    app.use(h3.createRouter()
      .post('/publish', (await import('../../server/api/catalog/decorations/publish.post')).default)
      .get('/files/:hash/:name', (await import('../../server/api/catalog/decorations/files/[hash]/[name].get')).default))
    server.on('request', h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as any).port}`
  })
  beforeEach(() => {
    blobs.clear()
    project = null
    query.mockReset().mockImplementation(async (sql: string, params: any[]) => {
      if (sql.startsWith('INSERT INTO cosmetic_blob')) blobs.set(params[0], params[1])
      if (sql.startsWith('INSERT INTO project')) project = { id: params[0], slug: params[1], title: params[3], summary: params[4], status: params[6], meta: JSON.parse(params[8]), number: '1.0.0' }
      return { rows: [], rowCount: 1 }
    })
    vi.mocked(usePool).mockReturnValue({ connect: async () => ({ query, release: () => {} }) } as any)
    vi.mocked(one).mockImplementation(async (sql: string, params?: any[]) => sql.includes('COUNT(*)') ? { n: 6 } : { content: blobs.get(params![0]) })
    vi.mocked(q).mockImplementation(async () => [{ ...project, sha512: [...blobs.keys()][0] }])
    vi.stubGlobal('ensureBuiltinDecorations', async () => {})
    vi.mocked(decorationPlayerSnapshot).mockReset().mockImplementation(async name => ({ ...DEFAULT_DECORATION_PLAYER, ...(name === 'OtherPlayer' ? { name: 'OtherPlayer', uuid: 'b'.repeat(32), model: 'classic' as const } : {}), skin: skin.toString('base64') }))
  })
  afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); vi.unstubAllGlobals() })
  const create = (previewPlayerName?: unknown, allowOutline?: boolean, variants?: unknown) => fetch(base + '/publish', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Player tail', slug: 'player-tail', summary: 'A tail with a selected catalog player.', authorship: true, previewPlayerName, bundle: { format: 1, slot: 'tail', files: { ...files, ...(variants ? { 'variants.json': variants } : {}) }, allowOutline } }) })

  it('keeps validated model styles in the bundle, metadata and catalog response', async () => {
    const bone = (files['geometry.json'] as any)['minecraft:geometry'][0].bones[0].name
    const variants = [{ id: 'default', label: 'Original' }, { id: 'plain', label: 'Plain', hide: [bone] }]
    const response = await create(undefined, false, variants)
    expect(response.status).toBe(201)
    const created = await response.json()
    expect(created.variants).toEqual(variants)
    expect(project.meta.variants).toEqual(variants)
    expect((await listDecorations())[0]!.variants).toEqual(variants)
    const invalid = await create(undefined, false, [{ id: 'bad', label: 'Bad', hide: ['missing-bone'] }])
    expect(invalid.status).toBe(400)
  })

  it.each([true, false])('keeps the author outline choice %s in the immutable bundle and catalog response', async allowOutline => {
    const response = await create(undefined, allowOutline)
    expect(response.status).toBe(201)
    const created = await response.json()
    expect(created.allowOutline).toBe(allowOutline)
    expect(project.meta.allowOutline).toBe(allowOutline)
    expect(JSON.parse(blobs.get(created.sha512)!.toString()).allowOutline).toBe(allowOutline)
    expect((await listDecorations())[0]!.allowOutline).toBe(allowOutline)
  })

  it.each([undefined, 'OtherPlayer'])('saves and serves the chosen skin, model, name and immutable bundle for %s', async name => {
    const response = await create(name)
    expect(response.status).toBe(201)
    const created = await response.json()
    expect(decorationPlayerSnapshot).toHaveBeenCalledWith(name)
    expect(created.previewPlayer).toMatchObject({ name: name ?? 'MakotoPD', model: name ? 'classic' : 'slim' })
    const bundle = JSON.parse(blobs.get(created.sha512)!.toString())
    expect(bundle.previewPlayer.skin).toBe(skin.toString('base64'))
    expect(project.meta.previewPlayer.name).toBe(name ?? 'MakotoPD')
    expect(project.meta.previewPlayer.skin).toBeUndefined()
    const listed = (await listDecorations())[0]!
    expect(listed.previewPlayer).toEqual(created.previewPlayer)
    expect(created.previewPlayer.skin).toBe(`/api/catalog/decorations/files/${created.sha512}/preview-skin.png`)
    const image = await fetch(`${base}/files/${created.sha512}/preview-skin.png`)
    expect(image.status).toBe(200)
    expect(image.headers.get('content-type')).toBe('image/png')
    expect(image.headers.get('cache-control')).toBe('private, no-store')
    expect(Buffer.from(await image.arrayBuffer())).toEqual(skin)
  })
  it('does not open a transaction or write files when the chosen player cannot be resolved', async () => {
    vi.mocked(decorationPlayerSnapshot).mockRejectedValue(createError({ statusCode: 404, statusMessage: 'Player not found' }))
    const response = await create('Unknown')
    expect(response.status).toBe(404)
    expect(query).not.toHaveBeenCalled()
    expect(blobs.size).toBe(0)
  })
})
