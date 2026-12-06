import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { catalogPose, decorationRenderFaces, renderCatalogDecoration, renderCatalogOutfit, trimCatalogRender, type CatalogRenderSource } from '../../app/lib/decorations/catalogRender'
import { renderSkin, type Texture } from '../../app/utils/mc/skinRender'
import { BUILTIN_DECORATIONS } from '../../shared/utils/decorations'

async function texture(path: string): Promise<Texture> {
  const { data, info } = await sharp(readFileSync(path)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }
}
async function source(id: string, slot: string): Promise<CatalogRenderSource> {
  const directory = `server/assets/cosmetics/${id}`
  const files: Record<string, unknown> = {}, textures: Record<string, Texture> = {}
  for (const name of readdirSync(directory)) {
    if (name.endsWith('.json')) files[name] = JSON.parse(readFileSync(`${directory}/${name}`, 'utf8'))
    if (name.endsWith('.png')) textures[name] = await texture(`${directory}/${name}`)
  }
  return { slot, files, textures }
}
const digest = (data: Uint8ClampedArray) => createHash('sha256').update(data).digest('hex')

describe('decoration catalog renders', () => {
  it('wears a whole set at once, one decoration per slot', async () => {
    const skin = await texture('public/skins/steve.png')
    const [crown, wings, tail, aura, trail] = await Promise.all([source('crystal_crown', 'head'), source('moth_wings', 'back'), source('fox_tail', 'tail'), source('stardust_aura', 'particles'), source('stardust_trail', 'particles')])
    const outfit = renderCatalogOutfit(skin, [crown, wings, tail, aura], 256)
    expect(digest(renderCatalogOutfit(skin, [crown, wings, tail, aura, trail], 256).data)).toBe(digest(outfit.data))
    expect(digest(outfit.data)).not.toBe(digest(renderCatalogOutfit(skin, [crown, wings, aura], 256).data))
    expect(digest(outfit.data)).not.toBe(digest(renderCatalogOutfit(skin, [crown, wings, tail, aura], 256, true).data))
    if (process.env.OUTFIT_PREVIEW) {
      const trimmed = trimCatalogRender(renderCatalogOutfit(skin, [crown, wings, tail, aura], 512))
      writeFileSync(process.env.OUTFIT_PREVIEW, await sharp(Buffer.from(trimmed.data), { raw: { width: trimmed.width, height: trimmed.height, channels: 4 } }).png().toBuffer())
    }
  })
  it('moves only decoration geometry upward without changing texture coordinates', async () => {
    const assets = await source('moth_wings', 'back'), pose = catalogPose('back')
    const original = decorationRenderFaces(assets, pose)
    const raised = decorationRenderFaces({ ...assets, height: 2.25 }, pose)
    expect(raised).toHaveLength(original.length)
    raised.forEach((face, i) => {
      expect(face.uvs).toEqual(original[i]!.uvs)
      face.corners.forEach((point, j) => {
        expect(point[0]).toBe(original[i]!.corners[j]![0])
        expect(point[1]).toBeCloseTo(original[i]!.corners[j]![1] + 2.25)
        expect(point[2]).toBe(original[i]!.corners[j]![2])
      })
    })
  })
  for (const item of BUILTIN_DECORATIONS) it(`renders ${item.id} from its original assets with studio lighting and a ground shadow`, async () => {
    const skin = await texture('public/skins/steve.png')
    const assets = await source(item.id, item.slot)
    const pose = catalogPose(item.slot)
    const faces = decorationRenderFaces(assets, pose)
    expect(faces.length).toBeGreaterThan(0)
    expect(faces.every(face => face.corners.every(corner => corner.every(Number.isFinite)))).toBe(true)
    const result = renderCatalogDecoration(skin, assets, 256)
    expect(result.width).toBe(256)
    let opaque = 0, shadow = 0
    for (let pixel = 0; pixel < result.data.length; pixel += 4) {
      if (result.data[pixel + 3]! > 200) opaque++
      if (result.data[pixel] === 0 && result.data[pixel + 1] === 0 && result.data[pixel + 2] === 0 && result.data[pixel + 3]! > 0 && result.data[pixel + 3]! < 71) shadow++
    }
    expect(opaque).toBeGreaterThan(1500)
    expect(shadow).toBeGreaterThan(30)
    expect(digest(renderCatalogDecoration(skin, assets, 256).data)).toBe(digest(result.data))
    const framed = trimCatalogRender(result)
    const subject = { left: framed.width, right: -1, top: framed.height, bottom: -1 }
    for (let y = 0; y < framed.height; y++) for (let x = 0; x < framed.width; x++) {
      if (framed.data[(y * framed.width + x) * 4 + 3]! <= 70) continue
      subject.left = Math.min(subject.left, x); subject.right = Math.max(subject.right, x)
      subject.top = Math.min(subject.top, y); subject.bottom = Math.max(subject.bottom, y)
    }
    expect(Math.abs((subject.left + subject.right) / 2 - (framed.width - 1) / 2)).toBeLessThanOrEqual(.5)
    expect(Math.abs((subject.top + subject.bottom) / 2 - (framed.height - 1) / 2)).toBeLessThanOrEqual(.5)
    const visiblePixels = (data: Uint8ClampedArray) => data.filter((value, i) => i % 4 === 3 && value >= 2).length
    expect(visiblePixels(framed.data)).toBe(visiblePixels(result.data))
    const flat = renderSkin({ skin, pose, crop: 'full', model: 'classic', size: 256, faces, margin: .84 })
    expect(digest(result.data)).not.toBe(digest(flat.data))
    if (process.env.SPECTRA_RENDER_ARTIFACTS) writeFileSync(`${process.env.SPECTRA_RENDER_ARTIFACTS}/${item.id}.png`, await sharp(Buffer.from(result.data), { raw: { width: 256, height: 256, channels: 4 } }).png().toBuffer())
  })
  it('pads beyond the original canvas to centre a subject without clipping its shadow', () => {
    const data = new Uint8ClampedArray(100 * 100 * 4)
    for (let y = 10; y <= 80; y++) for (let x = 20; x <= 40; x++) data[(y * 100 + x) * 4 + 3] = 255
    data[(85 * 100 + 90) * 4 + 3] = 40
    const framed = trimCatalogRender({ data, width: 100, height: 100 })
    expect(framed.width).toBeGreaterThan(100)
    expect(framed.data.filter((value, i) => i % 4 === 3 && value === 40)).toHaveLength(1)
    expect(framed.data.filter((value, i) => i % 4 === 3 && value === 255)).toHaveLength(21 * 71)
  })
  it('keeps Wisp separate from the particle slot and lights emissive faces', async () => {
    const assets = await source('wisp', 'companion')
    const faces = decorationRenderFaces(assets, catalogPose('companion'))
    expect(faces.every(face => !face.unlit && face.castsShadow !== false)).toBe(true)
    expect(faces.some(face => face.emissive)).toBe(true)
  })
  it('shows a second angle and preserves a clear particle trail', async () => {
    const skin = await texture('public/skins/steve.png')
    const crown = await source('crystal_crown', 'head')
    expect(digest(renderCatalogDecoration(skin, crown, 128).data)).not.toBe(digest(renderCatalogDecoration(skin, crown, 128, true).data))
    const trail = decorationRenderFaces(await source('stardust_trail', 'particles'), catalogPose('particles'))
    expect(trail.every(face => face.unlit && face.castsShadow === false)).toBe(true)
    expect(Math.min(...trail.flatMap(face => face.corners.map(corner => corner[0])))).toBeLessThan(-5)
  })
  it('renders the selected player with its actual Slim or Classic arm model', async () => {
    const skin = await texture('public/skins/makotopd-c99628852983.png')
    const assets = await source('crystal_crown', 'head')
    const slim = renderCatalogDecoration(skin, { ...assets, model: 'slim' }, 128)
    const classic = renderCatalogDecoration(skin, { ...assets, model: 'classic' }, 128)
    expect(digest(slim.data)).not.toBe(digest(classic.data))
    expect(digest(slim.data)).not.toBe(digest(renderCatalogDecoration(await texture('public/skins/steve.png'), assets, 128).data))
  })
})
