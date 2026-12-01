import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { catalogPose, decorationRenderFaces, renderCatalogDecoration, type CatalogRenderSource } from '../../app/lib/decorations/catalogRender'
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
    const flat = renderSkin({ skin, pose, crop: 'full', model: 'classic', size: 256, faces, margin: .84 })
    expect(digest(result.data)).not.toBe(digest(flat.data))
    if (process.env.SPECTRA_RENDER_ARTIFACTS) writeFileSync(`${process.env.SPECTRA_RENDER_ARTIFACTS}/${item.id}.png`, await sharp(Buffer.from(result.data), { raw: { width: 256, height: 256, channels: 4 } }).png().toBuffer())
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
})
