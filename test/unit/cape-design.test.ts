import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { capeAtlas, capeCrop, capeFaceSize, capeLayout, decorationCapeUrl } from '../../shared/utils/cape-design'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'
import { capeMetadata, validateCapePng } from '../../server/utils/decoration-capes'
import { isConfigurable, validateDecorationSettings } from '../../shared/utils/decoration-options'
import { renderCatalogDecoration } from '../../app/lib/decorations/catalogRender'

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const files = (id: string) => ({ 'cape.json': json(`creator-examples/capes/${id}/cape.json`), 'texture.png': readFileSync(`creator-examples/capes/${id}/texture.png`).toString('base64') })

describe('cape design and HD image preparation', () => {
  it('keeps a 10:16 crop inside landscape, portrait and small images at every edge', () => {
    for (const [w, h] of [[4000, 3000], [3000, 5000], [10, 16], [1, 1]]) for (const zoom of [1, 2, 4]) for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
      const crop = capeCrop(w!, h!, zoom, x, y)
      expect(crop.width / crop.height).toBeCloseTo(10 / 16)
      expect(crop.x).toBeGreaterThanOrEqual(0)
      expect(crop.y).toBeGreaterThanOrEqual(0)
      expect(crop.x + crop.width).toBeLessThanOrEqual(w! + .00001)
      expect(crop.y + crop.height).toBeLessThanOrEqual(h! + .00001)
    }
    expect(() => capeCrop(0, 10)).toThrow()
    expect(() => capeCrop(NaN, 10)).toThrow()
    expect(capeFaceSize(capeCrop(4000, 6000))).toEqual({ width: 640, height: 1024, scale: 64 })
    expect(capeFaceSize(capeCrop(100, 160))).toEqual({ width: 100, height: 160, scale: 10 })
  })

  it('places an asymmetric picture upright on the back, inside and edge strips', () => {
    const data = new Uint8ClampedArray(10 * 16 * 4)
    for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) data.set([x * 20, y * 15, 123, 255], (y * 10 + x) * 4)
    const atlas = capeAtlas({ width: 10, height: 16, data })
    const at = (x: number, y: number) => [...atlas.data.subarray((y * atlas.width + x) * 4, (y * atlas.width + x) * 4 + 4)]
    expect([atlas.width, atlas.height]).toEqual([22, 17])
    expect(at(1, 1)).toEqual([0, 0, 123, 255])
    expect(at(10, 16)).toEqual([180, 225, 123, 255])
    expect(at(12, 1)).toEqual(at(1, 1))
    expect(at(0, 8)).toEqual(at(1, 8))
    expect(at(11, 8)).toEqual(at(10, 8))
    expect(at(1, 0)).toEqual(at(1, 1))
    expect(at(11, 0)).toEqual(at(1, 16))
    expect(() => capeAtlas({ width: 11, height: 16, data })).toThrow()
  })

  it('validates original Spectra and seven preset capes without geometry or tinting', async () => {
    for (const id of ['spectra_cape', 'custom_cape']) {
      const assets = files(id)
      const result = await validateDecorationBundle({ format: 1, slot: 'cloak', files: assets, allowOutline: true })
      expect(result.bundle.allowOutline).toBe(false)
      const cape = capeMetadata(result.bundle.files)!
      expect(cape.presets).toHaveLength(id === 'spectra_cape' ? 1 : 7)
      expect(cape.presets[0]).not.toHaveProperty('texture')
      expect(cape.presets[0]!.width).toBe(id === 'spectra_cape' ? 352 : 22)
      const image = await validateCapePng(assets['texture.png'])
      expect(image.content.toString('base64')).toBe(assets['texture.png'])
      expect(isConfigurable({ id, slot: 'cloak', cape })).toBe(id === 'custom_cape')
    }
  })

  it('accepts a 640×1024 visible HD face and rejects invalid atlases, duplicate IDs and extra files', async () => {
    const face = { width: 640, height: 1024, data: new Uint8ClampedArray(640 * 1024 * 4).fill(210) }
    const atlas = capeAtlas(face)
    const png = await sharp(Buffer.from(atlas.data), { raw: { width: atlas.width, height: atlas.height, channels: 4 } }).png().toBuffer()
    expect(capeLayout(atlas.width, atlas.height)?.scale).toBe(64)
    expect((await validateCapePng(png.toString('base64'))).width).toBe(1408)
    const square = await sharp({ create: { width: 100, height: 100, channels: 4, background: '#ff0000' } }).png().toBuffer()
    await expect(validateCapePng(square.toString('base64'))).rejects.toThrow()
    await expect(validateCapePng('not an image')).rejects.toThrow()
    const duplicate = files('custom_cape'); duplicate['cape.json'].presets[1].id = duplicate['cape.json'].presets[0].id
    await expect(validateDecorationBundle({ format: 1, slot: 'cloak', files: duplicate })).rejects.toThrow('unique')
    await expect(validateDecorationBundle({ format: 1, slot: 'cloak', files: { ...files('spectra_cape'), 'geometry.json': {} } })).rejects.toThrow('only')
  })

  it('allows only the declared preset or a custom-upload hash and keeps URLs on this site', async () => {
    const assets = files('custom_cape')
    await validateDecorationBundle({ format: 1, slot: 'cloak', files: assets })
    const item = { id: 'custom-cape', slot: 'cloak', cape: capeMetadata(assets), assetUrl: `/api/catalog/decorations/files/${'a'.repeat(128)}/bundle.spectra-cosmetic` }
    expect(validateDecorationSettings(item, { cape: 'moon' })).toEqual({ cape: 'moon' })
    expect(validateDecorationSettings(item, { cape: 'forest' })).toEqual({})
    const hash = 'b'.repeat(128)
    expect(validateDecorationSettings(item, { cape: 'upload:' + hash })).toEqual({ cape: 'upload:' + hash })
    expect(decorationCapeUrl(item, 'moon')).toMatch(/\/cape-moon\.png$/)
    expect(decorationCapeUrl(item, 'upload:' + hash)).toBe(`/api/catalog/decorations/capes/${hash}/texture.png`)
    expect(decorationCapeUrl({ ...item, assetUrl: 'https://example.test/texture.png' })).toBeNull()
    expect(() => validateDecorationSettings({ ...item, cape: { ...item.cape!, custom: false } }, { cape: 'upload:' + hash })).toThrow()
    expect(() => validateDecorationSettings(item, { cape: 'https://example.test/texture.png' })).toThrow()
  })

  it('renders the original HD Spectra texture on the native cape without model geometry', async () => {
    const decode = async (path: string) => { const { data, info } = await sharp(readFileSync(path)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) } }
    const skin = await decode('public/skins/makotopd-c99628852983.png'), cape = await decode('creator-examples/capes/spectra_cape/texture.png')
    const rendered = renderCatalogDecoration(skin, { slot: 'cloak', files: files('spectra_cape'), textures: { 'texture.png': cape } }, 320)
    const plain = renderCatalogDecoration(skin, { slot: 'cloak', files: {}, textures: {} }, 320)
    expect(rendered.data).not.toEqual(plain.data)
    expect(rendered.data.filter((value, i) => i % 4 === 3 && value > 70).length).toBeGreaterThan(1000)
  })
})
