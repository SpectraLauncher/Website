import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decorationPlayerSnapshot } from '../../server/utils/decoration-player'
import { resolveProfile } from '../../server/utils/mojang'
import { DEFAULT_DECORATION_PLAYER } from '../../shared/utils/decoration-player'

vi.mock('../../server/utils/mojang', () => ({ resolveProfile: vi.fn() }))
const skin = readFileSync('public' + DEFAULT_DECORATION_PLAYER.skin)
const profile = { name: 'OtherPlayer', uuid: 'a'.repeat(32), model: 'classic' as const, skin: 'https://textures.minecraft.net/texture/' + 'a'.repeat(64), cape: null }

beforeEach(() => {
  vi.mocked(resolveProfile).mockReset().mockResolvedValue(profile)
  vi.stubGlobal('useStorage', () => ({ getItemRaw: async () => skin }))
  vi.stubGlobal('fetch', vi.fn(async () => new Response(skin)))
})
afterEach(() => vi.unstubAllGlobals())

describe('catalog player snapshots', () => {
  it('pins MakotoPD and the Slim model without a network request', async () => {
    expect(await decorationPlayerSnapshot(undefined)).toEqual({ ...DEFAULT_DECORATION_PLAYER, skin: skin.toString('base64') })
    expect(await decorationPlayerSnapshot(' makotopd ')).toEqual(await decorationPlayerSnapshot('MakotoPD'))
    expect(resolveProfile).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })
  it('resolves and saves another player skin', async () => {
    const snapshot = await decorationPlayerSnapshot('OtherPlayer')
    expect(snapshot).toMatchObject({ name: 'OtherPlayer', uuid: 'a'.repeat(32), model: 'classic' })
    expect((await sharp(Buffer.from(snapshot.skin, 'base64')).metadata()).width).toBe(64)
    expect(resolveProfile).toHaveBeenCalledWith('OtherPlayer')
    expect(fetch).toHaveBeenCalledWith(profile.skin, expect.objectContaining({ redirect: 'error' }))
  })
  it('expands old 64 × 32 skins into the same 64 × 64 format as the live preview', async () => {
    const legacy = await sharp(skin).extract({ left: 0, top: 0, width: 64, height: 32 }).png().toBuffer()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(legacy)))
    const snapshot = await decorationPlayerSnapshot('OtherPlayer')
    expect(await sharp(Buffer.from(snapshot.skin, 'base64')).metadata()).toMatchObject({ width: 64, height: 64 })
  })
  it.each([null, {}, '../admin', 'x'.repeat(17), 'https://example.com'])('rejects invalid names before any lookup: %s', async name => {
    await expect(decorationPlayerSnapshot(name)).rejects.toMatchObject({ statusCode: 400 })
    expect(resolveProfile).not.toHaveBeenCalled()
  })
  it('reports an unknown player without saving a fallback skin', async () => {
    vi.mocked(resolveProfile).mockResolvedValue(null)
    await expect(decorationPlayerSnapshot('NotFound')).rejects.toMatchObject({ statusCode: 404 })
    expect(fetch).not.toHaveBeenCalled()
  })
  it.each(['https://example.com/skin.png', 'http://127.0.0.1/skin.png', 'https://textures.minecraft.net/texture/abc?url=private', null])('refuses non-texture locations: %s', async location => {
    vi.mocked(resolveProfile).mockResolvedValue({ ...profile, skin: location })
    await expect(decorationPlayerSnapshot('OtherPlayer')).rejects.toMatchObject({ statusCode: 422 })
    expect(fetch).not.toHaveBeenCalled()
  })
  it('bounds downloads and reports unreadable images', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(512 * 1024 + 1))))
    await expect(decorationPlayerSnapshot('OtherPlayer')).rejects.toMatchObject({ statusCode: 502 })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not a PNG')))
    await expect(decorationPlayerSnapshot('OtherPlayer')).rejects.toMatchObject({ statusCode: 422 })
  })
})
