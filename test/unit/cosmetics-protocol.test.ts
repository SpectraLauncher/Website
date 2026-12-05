import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runtimeConfig } from '../setup/globals'
import { cosmeticCapeFile, cosmeticModelFile, createCosmeticSession, forgetGameCatalog, updateCosmeticState } from '../../server/utils/cosmetics'
import { optionalUser } from '../../server/utils/auth'
import { exec, one, q } from '../../server/utils/db'
import { listDecorations } from '../../server/utils/decoration-catalog'
import { readCapeUpload } from '../../server/utils/decoration-capes'
import { BUILTIN_DECORATIONS, type Decoration } from '../../shared/utils/decorations'

vi.mock('../../server/utils/auth', () => ({ optionalUser: vi.fn() }))
vi.mock('../../server/utils/db', () => ({ exec: vi.fn(), one: vi.fn(), q: vi.fn() }))
vi.mock('../../server/utils/rateLimit', () => ({ rateLimit: vi.fn(), clientIp: () => '127.0.0.1' }))
vi.mock('../../server/utils/decoration-catalog', () => ({ listDecorations: vi.fn() }))
vi.mock('../../server/utils/decoration-capes', () => ({ readCapeUpload: vi.fn() }))

const uuid = '3c5ae9e3-4797-4f36-a037-b32f7977cf02'
const remote = 'c157afbf-d3ae-3ee2-a8ed-c832d4745939'
const token = 'a'.repeat(43)
const hash = (letter: string) => letter.repeat(128)
const bundleUrl = (letter: string) => `/api/catalog/decorations/files/${hash(letter)}/bundle.spectra-cosmetic`
const LANTERN = 'Hx7Lk2Qa', CAPE = 'Cp9Rt4Zm', DRAFT = 'Dr4ft000'
const CATALOG: Decoration[] = [
  ...BUILTIN_DECORATIONS.map(item => ({ ...item, builtinId: item.id, assetUrl: bundleUrl('a') })),
  { id: LANTERN, slug: 'lantern-hat', title: 'Lantern hat', summary: '', slot: 'head', priceMinor: 0, currency: 'EUR', assetUrl: bundleUrl('b'), channels: [{ label: 'Glass', default: '#ffcc00' }] },
  { id: CAPE, slug: 'storm-cape', title: 'Storm cape', summary: '', slot: 'cloak', priceMinor: 0, currency: 'EUR', assetUrl: bundleUrl('c'), cape: { custom: true, presets: [{ id: 'default', label: 'Default', width: 64, height: 32 }, { id: 'night', label: 'Night', width: 128, height: 64 }] } },
]
const event = (params: Record<string, string> = {}, bearer = token) => ({ headers: { authorization: `Bearer ${bearer}` }, context: { params } }) as any
const read = (body: unknown) => vi.fn(async () => body)
const admin = { uuid, role: 'admin' }

beforeEach(() => {
  vi.resetAllMocks()
  runtimeConfig.cosmeticsPublic = false
  vi.mocked(optionalUser).mockResolvedValue(null)
  vi.mocked(listDecorations).mockResolvedValue(CATALOG)
  forgetGameCatalog()
  vi.stubGlobal('$fetch', vi.fn(async () => ({ id: uuid.replaceAll('-', '') })))
  vi.stubGlobal('setResponseHeader', vi.fn())
  vi.stubGlobal('getRouterParam', (e: any, name: string) => e.context.params[name])
})

describe('protocol 2: any published decoration, from the account wardrobe', () => {
  it('a linked profile wears its website wardrobe, never the outdated list its game reports', async () => {
    vi.mocked(one).mockResolvedValueOnce(admin)
    vi.mocked(q).mockResolvedValueOnce([
      { uuid, wear: ['crystal_crown'], owner_id: 'player', owner_wear: [LANTERN, 'wisp'], settings: { [LANTERN]: { colors: { color_0: '#00ff88' }, height: 1.5 }, wisp: { side: 'right' } } },
    ])
    const result = await updateCosmeticState(event(), read({ protocol: 2, wear: ['crystal_crown', 'fox_tail'], players: [] })) as any
    expect(result.protocol).toBe(2)
    expect(result.wear).toEqual([LANTERN, 'wisp'])
    expect(result.looks).toEqual({ [LANTERN]: { tints: ['#00ff88'], height: 1.5 }, wisp: { mirror: true } })
    expect(result.models).toEqual({ [LANTERN]: { sha512: hash('b'), slot: 'head' }, wisp: { sha512: hash('a'), slot: 'companion' } })
    // The report only refreshes presence and the unlinked fallback; nothing touches the wardrobe.
    expect(vi.mocked(exec).mock.calls.map(([sql]) => sql).join()).not.toMatch(/cosmetic_wardrobe/)
  })

  it('tells about other players’ new decorations, with their own options, and drops ones no longer published', async () => {
    vi.mocked(one).mockResolvedValueOnce(admin)
    vi.mocked(q).mockResolvedValueOnce([
      { uuid, wear: [], owner_id: null, owner_wear: null, settings: null },
      { uuid: remote, wear: [], owner_id: 'friend', owner_wear: [CAPE, DRAFT, 'moth_wings'], settings: { [CAPE]: { cape: 'night' }, moth_wings: { variant: 'matte' } } },
    ])
    const result = await updateCosmeticState(event(), read({ protocol: 2, wear: [], players: [remote] })) as any
    expect(result.players).toEqual([{ uuid: remote, wear: [CAPE, 'moth_wings'], badge: true, looks: { [CAPE]: { cape: 'night' }, moth_wings: { glow: false } } }])
    expect(Object.keys(result.models)).toEqual([CAPE, 'moth_wings'])
    expect(result.wear).toEqual([])
  })

  it('an unlinked profile wears what its game reports, of the bundled decorations', async () => {
    vi.mocked(one).mockResolvedValueOnce(admin)
    vi.mocked(q).mockResolvedValueOnce([{ uuid, wear: ['fox_tail'], owner_id: null, owner_wear: null, settings: null }])
    const result = await updateCosmeticState(event(), read({ protocol: 2, wear: ['fox_tail', LANTERN], players: [] })) as any
    expect(exec).toHaveBeenCalledWith(expect.stringContaining('UPDATE cosmetic_profile'), [['fox_tail'], expect.any(Number), uuid])
    expect(result.wear).toEqual(['fox_tail'])
  })

  it('protocol 1 games hear only of the bundled six, and get no options they would refuse', async () => {
    vi.mocked(one).mockResolvedValueOnce(admin)
    vi.mocked(q).mockResolvedValueOnce([
      { uuid, wear: ['wisp'], owner_id: 'player', owner_wear: [LANTERN, 'wisp'], settings: { wisp: { side: 'right', height: 2 } } },
      { uuid: remote, wear: [], owner_id: 'friend', owner_wear: [CAPE, 'fox_tail'], settings: { fox_tail: { height: -1 } } },
    ])
    const result = await updateCosmeticState(event(), read({ wear: ['wisp', LANTERN], players: [remote] })) as any
    expect(result).toEqual({ protocol: 1, ttl: 30_000, looks: { wisp: { mirror: true } }, players: [{ uuid: remote, wear: ['fox_tail'], badge: true, looks: {} }] })
  })

  it('a launch with new or unknown ids in its list still starts a session, and never writes the wardrobe', async () => {
    vi.mocked(optionalUser).mockResolvedValue({ id: 'admin', role: 'admin' } as any)
    const result = await createCosmeticSession(event(), read({ minecraftToken: 'minecraft-secret-token', wear: [LANTERN, 'gone_model', 'wisp'] }))
    expect(result.token).toHaveLength(43)
    expect(exec).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO cosmetic_profile'), [uuid, ['wisp']])
    expect(vi.mocked(exec).mock.calls.map(([sql]) => sql).join()).not.toMatch(/cosmetic_wardrobe/)
  })
})

describe('model and cape files for games', () => {
  it('serve nothing without a live scoped session, or for a malformed hash', async () => {
    await expect(cosmeticModelFile(event({ hash: hash('b') }, 'not-a-token'))).rejects.toMatchObject({ statusCode: 404 })
    vi.mocked(one).mockResolvedValueOnce(undefined)
    await expect(cosmeticModelFile(event({ hash: hash('b') }))).rejects.toMatchObject({ statusCode: 404 })
    vi.mocked(one).mockResolvedValueOnce({ uuid, role: 'user' })
    await expect(cosmeticModelFile(event({ hash: hash('b') }))).rejects.toMatchObject({ statusCode: 404 })
    for (const bad of ['../../etc/passwd', 'B'.repeat(128), hash('b').slice(1)]) {
      vi.mocked(one).mockResolvedValueOnce(admin)
      await expect(cosmeticModelFile(event({ hash: bad }))).rejects.toMatchObject({ statusCode: 404 })
    }
    expect(one).toHaveBeenCalledTimes(5)
  })

  it('serve a bundle only while its decoration is published', async () => {
    const content = Buffer.from('{"format":1}')
    vi.mocked(one).mockResolvedValueOnce(admin).mockResolvedValueOnce({ content })
    expect(await cosmeticModelFile(event({ hash: hash('b') }))).toBe(content)
    expect(vi.mocked(one).mock.calls[1]).toEqual([expect.stringContaining("p.status = 'published'"), [hash('b')]])
    vi.mocked(one).mockResolvedValueOnce(admin).mockResolvedValueOnce(undefined)
    await expect(cosmeticModelFile(event({ hash: hash('d') }))).rejects.toMatchObject({ statusCode: 404 })
  })

  it('serve a custom cape only while a live session wears it', async () => {
    vi.mocked(one).mockResolvedValueOnce(admin).mockResolvedValueOnce(undefined)
    await expect(cosmeticCapeFile(event({ hash: hash('e') }))).rejects.toMatchObject({ statusCode: 404 })
    expect(vi.mocked(one).mock.calls[1]![1]).toEqual([hash('e'), `upload:${hash('e')}`, expect.any(Number)])
    expect(readCapeUpload).not.toHaveBeenCalled()
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47])
    vi.mocked(one).mockResolvedValueOnce(admin).mockResolvedValueOnce({ user_id: 'friend' })
    vi.mocked(readCapeUpload).mockResolvedValueOnce(png)
    expect(await cosmeticCapeFile(event({ hash: hash('e') }))).toBe(png)
    expect(readCapeUpload).toHaveBeenCalledWith('friend', hash('e'))
  })
})
