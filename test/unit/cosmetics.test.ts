import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { runtimeConfig } from '../setup/globals'
import { accountCosmeticLooks, cosmeticLooks, cosmeticPlayers, cosmeticTokenHash, cosmeticUuid, cosmeticWear, createCosmeticSession, forgetGameCatalog, updateCosmeticState } from '../../server/utils/cosmetics'
import { optionalUser } from '../../server/utils/auth'
import { exec, one, q } from '../../server/utils/db'
import { listDecorations } from '../../server/utils/decoration-catalog'
import { BUILTIN_DECORATIONS, type Decoration } from '../../shared/utils/decorations'

vi.mock('../../server/utils/auth', () => ({ optionalUser: vi.fn() }))
vi.mock('../../server/utils/db', () => ({ exec: vi.fn(), one: vi.fn(), q: vi.fn() }))
vi.mock('../../server/utils/rateLimit', () => ({ rateLimit: vi.fn(), clientIp: () => '127.0.0.1' }))
vi.mock('../../server/utils/decoration-catalog', () => ({ listDecorations: vi.fn() }))

/** The published catalog as listDecorations gives it: the bundled six, then uploads with project ids. */
const bundleUrl = (letter: string) => `/api/catalog/decorations/files/${letter.repeat(128)}/bundle.spectra-cosmetic`
const CATALOG: Decoration[] = [
  ...BUILTIN_DECORATIONS.map(item => ({ ...item, builtinId: item.id, assetUrl: bundleUrl('a') })),
  { id: 'Hx7Lk2Qa', slug: 'lantern-hat', title: 'Lantern hat', summary: '', slot: 'head', priceMinor: 0, currency: 'EUR', assetUrl: bundleUrl('b'), channels: [{ label: 'Glass', default: '#ffcc00' }] },
  { id: 'Cp9Rt4Zm', slug: 'storm-cape', title: 'Storm cape', summary: '', slot: 'cloak', priceMinor: 0, currency: 'EUR', assetUrl: bundleUrl('c'), cape: { custom: true, presets: [{ id: 'default', label: 'Default', width: 64, height: 32 }, { id: 'night', label: 'Night', width: 128, height: 64 }] } },
]

const uuid = '3c5ae9e3-4797-4f36-a037-b32f7977cf02'
const remote = 'c157afbf-d3ae-3ee2-a8ed-c832d4745939'
const token = 'a'.repeat(43)
const event = { headers: { authorization: `Bearer ${token}` } } as any
const read = (body: unknown) => vi.fn(async () => body)

beforeEach(() => {
  vi.resetAllMocks()
  runtimeConfig.cosmeticsPublic = false
  vi.mocked(optionalUser).mockResolvedValue(null)
  vi.stubGlobal('$fetch', vi.fn(async () => ({ id: uuid.replaceAll('-', '') })))
  vi.stubGlobal('setResponseHeader', vi.fn())
  vi.mocked(listDecorations).mockResolvedValue(CATALOG)
  forgetGameCatalog()
})

describe('identyfikacja i katalog kosmetykow', () => {
  it('uses Wisp tint channels in protocol 2 and keeps the original hue instructions for old bundled mods', () => {
    const saved = { wisp: { colors: { glow: '#ff8800' }, side: 'right' } }
    expect(cosmeticLooks(['wisp'], saved, CATALOG, 2)).toEqual({ wisp: { tints: ['#ff8800'], mirror: true } })
    expect(cosmeticLooks(['wisp'], saved, CATALOG, 1)).toEqual({ wisp: { colors: [{ layer: 'glow', from: '#89dfe6', to: '#ff8800' }], mirror: true } })
    expect(cosmeticLooks(['wisp'], {}, CATALOG, 2)).toEqual({})
  })
  it('normalizuje UUID zamiast uzywac nicku', () => {
    expect(cosmeticUuid(uuid.replaceAll('-', '').toUpperCase())).toBe(uuid)
    for (const invalid of ['SpectraHost', '../file', '0'.repeat(36), null]) expect(() => cosmeticUuid(invalid)).toThrow()
  })
  it('odrzuca nieznane modele i ogranicza partie UUID', () => {
    expect(cosmeticWear(['wisp', 'wisp'])).toEqual(['wisp'])
    expect(cosmeticWear(['Hx7Lk2Qa', 'not_published'])).toEqual(['Hx7Lk2Qa', 'not_published'])
    for (const bad of [['https://attacker/model'], ['../wisp'], ['a'.repeat(65)], Array(17).fill('wisp'), 'wisp'])
      expect(() => cosmeticWear(bad)).toThrow()
    expect(() => cosmeticPlayers(Array(129).fill(uuid))).toThrow()
    expect(cosmeticPlayers([uuid, uuid])).toEqual([uuid])
  })
  it('akceptuje niezalezne efekty particles i zachowuje je w odpowiedzi dla drugiego gracza', async () => {
    expect(cosmeticWear(['stardust_aura', 'stardust_trail'])).toEqual(['stardust_aura', 'stardust_trail'])
    vi.mocked(one).mockResolvedValueOnce({ uuid, role: 'admin' })
    vi.mocked(q).mockResolvedValueOnce([{ uuid: remote, wear: ['stardust_trail'], settings: null }])
    const result = await updateCosmeticState(event, read({ wear: ['stardust_aura'], players: [remote] }))
    expect(exec).toHaveBeenCalledWith(expect.stringContaining('WHERE uuid = $3'), [['stardust_aura'], expect.any(Number), uuid])
    expect(result.players).toEqual([{ uuid: remote, wear: ['stardust_trail'], badge: true, looks: {} }])
  })
})

describe('sesja API', () => {
  it.each([null, { id: 'ordinary', role: 'user' }, { id: 'suspended', role: 'admin', banned: true }])('zamknieta funkcja daje 404 dla %j przed odczytem JSON', async user => {
    vi.mocked(optionalUser).mockResolvedValue(user as any)
    const body = read({})
    await expect(createCosmeticSession(event, body)).rejects.toMatchObject({ statusCode: 404 })
    expect(body).not.toHaveBeenCalled(); expect(exec).not.toHaveBeenCalled()
  })
  it('admin otrzymuje osobny token ograniczony do potwierdzonego UUID', async () => {
    vi.mocked(optionalUser).mockResolvedValue({ id: 'admin', role: 'admin' } as any)
    const result = await createCosmeticSession(event, read({ minecraftToken: 'minecraft-secret-token', uuid: remote, wear: ['crystal_crown'] }))
    expect(result.uuid).toBe(uuid); expect(result.token).toHaveLength(43)
    expect($fetch).toHaveBeenCalledWith('https://api.minecraftservices.com/minecraft/profile', expect.objectContaining({
      headers: { authorization: 'Bearer minecraft-secret-token' }, retry: 0,
    }))
    const session = vi.mocked(exec).mock.calls.find(([sql]) => sql.startsWith('INSERT INTO cosmetic_session'))!
    expect(session[1]).toEqual([cosmeticTokenHash(result.token), uuid, result.expires, 'admin'])
    expect(JSON.stringify(vi.mocked(exec).mock.calls)).not.toContain('minecraft-secret-token')
  })
  it('otwarcie wymaga jawnego true, a Minecraft nadal musi potwierdzic konto', async () => {
    runtimeConfig.cosmeticsPublic = 'false'
    await expect(createCosmeticSession(event, read({}))).rejects.toMatchObject({ statusCode: 404 })
    runtimeConfig.cosmeticsPublic = 'true'
    vi.mocked($fetch).mockRejectedValueOnce(new Error('invalid Minecraft session'))
    await expect(createCosmeticSession(event, read({ minecraftToken: 'minecraft-secret-token', wear: [] })))
      .rejects.toMatchObject({ statusCode: 422 })
    expect(exec).not.toHaveBeenCalled()
  })
})

describe('aktualizacja i widocznosc innych graczy', () => {
  it('bez sesji nie odczytuje ani stroju, ani UUID; anonim ma 404', async () => {
    const body = read({})
    await expect(updateCosmeticState({ headers: {} } as any, body)).rejects.toMatchObject({ statusCode: 404 })
    expect(body).not.toHaveBeenCalled(); expect(exec).not.toHaveBeenCalled()
  })
  it('zwykla sesja nie omija zamknietej bety', async () => {
    vi.mocked(one).mockResolvedValueOnce({ uuid, role: 'user' })
    await expect(updateCosmeticState(event, read({ wear: [], players: [] }))).rejects.toMatchObject({ statusCode: 404 })
    expect(exec).not.toHaveBeenCalled()
  })
  it('zawieszenie administratora uniewaznia dostep do zamknietej bety', async () => {
    vi.mocked(one).mockResolvedValueOnce({ uuid, role: 'admin', banned: true })
    await expect(updateCosmeticState(event, read({ wear: [], players: [] }))).rejects.toMatchObject({ statusCode: 404 })
    expect(exec).not.toHaveBeenCalled()
  })
  it('zapisuje tylko UUID z tokenu i pobiera tylko zazadana partie z aktywna obecnoscia', async () => {
    vi.mocked(one).mockResolvedValueOnce({ uuid, role: 'admin' })
    vi.mocked(q).mockResolvedValueOnce([{ uuid: remote, wear: ['moth_wings'], settings: null }])
    const result = await updateCosmeticState(event, read({ uuid: remote, wear: ['crystal_crown'], players: [remote] }))
    expect(result.players).toEqual([{ uuid: remote, wear: ['moth_wings'], badge: true, looks: {} }])
    expect(exec).toHaveBeenCalledWith(expect.stringContaining('WHERE uuid = $3'), [['crystal_crown'], expect.any(Number), uuid])
    expect(q).toHaveBeenCalledWith(expect.stringContaining('p.uuid = ANY($1::uuid[]) AND p.last_seen > $3'), [[uuid, remote], expect.any(Number), expect.any(Number)])
  })
  it('token przechowywany jest jako hash, a wygasla sesja jest odrzucana', async () => {
    vi.mocked(one).mockResolvedValueOnce(undefined)
    await expect(updateCosmeticState(event, read({ wear: [], players: [] }))).rejects.toMatchObject({ statusCode: 404 })
    expect(one).toHaveBeenCalledWith(expect.stringContaining('s.expires > $2'), [cosmeticTokenHash(token), expect.any(Number)])
  })
})

describe('opcje dekoracji z garderoby WWW', () => {
  it('wysyla wlasne i cudze opcje tylko dla noszonych przedmiotow i odrzuca nieaktualne', async () => {
    vi.mocked(one).mockResolvedValueOnce({ uuid, role: 'admin' })
    vi.mocked(q).mockResolvedValueOnce([
      { uuid, wear: ['wisp'], settings: { wisp: { side: 'right' }, fox_tail: { outline: true } } },
      { uuid: remote, wear: ['moth_wings', 'crystal_crown'], settings: { moth_wings: { colors: { wings: '#2f9e5a' }, variant: 'matte' }, crystal_crown: { variant: 'rainbow' } } },
    ])
    const result = await updateCosmeticState(event, read({ wear: ['wisp'], players: [remote] }))
    expect(result.looks).toEqual({ wisp: { mirror: true } })
    expect(result.players).toEqual([{ uuid: remote, wear: ['moth_wings', 'crystal_crown'], badge: true, looks: { moth_wings: { colors: [{ layer: 'base', from: '#8868a1', to: '#2f9e5a' }], glow: false } } }])
    expect(vi.mocked(q).mock.calls[0]![0]).toContain('LEFT JOIN cosmetic_wardrobe w ON w.user_id = s.owner_id')
  })
  it('nie zwraca wlasnego profilu jako innego gracza, gdy nie zostal zazadany', async () => {
    vi.mocked(one).mockResolvedValueOnce({ uuid, role: 'admin' })
    vi.mocked(q).mockResolvedValueOnce([{ uuid, wear: [], settings: null }])
    const result = await updateCosmeticState(event, read({ wear: [], players: [] }))
    expect(result.players).toEqual([])
    expect(result.looks).toEqual({})
  })
  it('sesja zalogowanego launchera laczy profil z kontem i oddaje jego opcje, takze po otwarciu funkcji', async () => {
    runtimeConfig.cosmeticsPublic = 'true'
    vi.mocked(optionalUser).mockResolvedValue({ id: 'player', role: 'user' } as any)
    vi.mocked(one).mockResolvedValueOnce({ settings: { fox_tail: { colors: { fur: '#3366ff' }, outline: true }, crystal_crown: { variant: 'band' } } })
    const result = await createCosmeticSession(event, read({ minecraftToken: 'minecraft-secret-token', wear: ['fox_tail', 'crystal_crown'] }))
    expect(result.looks).toEqual({ fox_tail: { colors: [{ layer: 'base', from: '#d27430', to: '#3366ff' }], outline: '#080a0c' }, crystal_crown: { hide: ['gem', 'ring'] } })
    expect(vi.mocked(exec).mock.calls.find(([sql]) => sql.startsWith('INSERT INTO cosmetic_session'))![1]![3]).toBe('player')
  })
  it('zawieszone konto nie laczy profilu, a anonim w otwartej funkcji dostaje domyslny wyglad', async () => {
    runtimeConfig.cosmeticsPublic = 'true'
    for (const user of [{ id: 'suspended', role: 'user', banned: true }, null]) {
      vi.mocked(exec).mockClear()
      vi.mocked(optionalUser).mockResolvedValue(user as any)
      const result = await createCosmeticSession(event, read({ minecraftToken: 'minecraft-secret-token', wear: ['wisp'] }))
      expect(result.looks).toEqual({})
      expect(vi.mocked(exec).mock.calls.find(([sql]) => sql.startsWith('INSERT INTO cosmetic_session'))![1]![3]).toBeNull()
    }
  })
})

describe('podglad wygladu w launcherze', () => {
  it('oddaje wyglad z garderoby zalogowanego konta, a zamknieta funkcja ukrywa go przed innymi', async () => {
    vi.mocked(optionalUser).mockResolvedValue({ id: 'admin', role: 'admin' } as any)
    vi.mocked(one).mockResolvedValueOnce({ settings: { wisp: { side: 'right' }, moth_wings: { variant: 'matte' }, fox_tail: { variant: 'gold' } } })
    expect(await accountCosmeticLooks(event)).toEqual({ protocol: 2, looks: { wisp: { mirror: true }, moth_wings: { glow: false } } })
    expect(one).toHaveBeenCalledWith(expect.stringContaining('FROM cosmetic_wardrobe WHERE user_id = $1'), ['admin'])
    for (const user of [null, { id: 'ordinary', role: 'user' }, { id: 'suspended', role: 'admin', banned: true }]) {
      vi.mocked(optionalUser).mockResolvedValue(user as any)
      await expect(accountCosmeticLooks(event)).rejects.toMatchObject({ statusCode: 404 })
    }
    runtimeConfig.cosmeticsPublic = 'true'
    vi.mocked(optionalUser).mockResolvedValue({ id: 'ordinary', role: 'user' } as any)
    vi.mocked(one).mockResolvedValueOnce(undefined)
    expect(await accountCosmeticLooks(event)).toEqual({ protocol: 2, looks: {} })
  })
})

describe('rzeczywiste endpointy HTTP', () => {
  it('anonim i zwykly uzytkownik dostaja 404 na obu trasach, takze dla wadliwego JSON', async () => {
    const require = createRequire(import.meta.url)
    const h3 = createRequire(require.resolve('nuxt/package.json'))('h3')
    vi.stubGlobal('defineEventHandler', h3.defineEventHandler)
    vi.stubGlobal('readBody', h3.readBody)
    vi.stubGlobal('getHeader', h3.getHeader)
    vi.stubGlobal('setResponseHeader', h3.setResponseHeader)
    const session = (await import('../../server/api/cosmetics/session.post')).default
    const state = (await import('../../server/api/cosmetics/state.post')).default
    const looks = (await import('../../server/api/cosmetics/looks.get')).default
    const app = h3.createApp()
    const router = h3.createRouter().post('/api/cosmetics/session', session).post('/api/cosmetics/state', state).get('/api/cosmetics/looks', looks)
    app.use(router)
    const server = createServer(h3.toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address() as { port: number }
    try {
      for (const user of [null, { id: 'ordinary', role: 'user' }]) {
        vi.mocked(optionalUser).mockResolvedValue(user as any)
        for (const path of ['session', 'state']) {
          const response = await fetch(`http://127.0.0.1:${address.port}/api/cosmetics/${path}`, {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: '{invalid',
          })
          expect(response.status, `${path} / ${JSON.stringify(user)}`).toBe(404)
        }
        expect((await fetch(`http://127.0.0.1:${address.port}/api/cosmetics/looks`)).status, JSON.stringify(user)).toBe(404)
      }
    } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())) }
  })
})
