import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { BREEZE_FRAMES, breezeGeometry, readBreezeAnimation } from '../../tools/lib/breeze-aura.mjs'
import { projectFromExport } from '../../tools/lib/blockbench-project.mjs'
import { parseAnimation, parseGeometry, poseBone, channelMap } from '../../app/lib/decorations/bedrock'
import { catalogPose, decorationRenderFaces, renderCatalogDecoration } from '../../app/lib/decorations/catalogRender'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'

const directory = 'creator-examples/blockbench/breeze_aura'
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const bundle = json(directory + '/breeze_aura.spectra-cosmetic')
const geometry = bundle.files['geometry.json'], bones = geometry['minecraft:geometry'][0].bones
const animation = parseAnimation(bundle.files['animations.json'], 'idle')!
async function texture(path: string) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }
}

describe('Breeze aura', () => {
  it('accepts the duplicate source animation without hiding a conflicting document', () => {
    const original = readFileSync('creator-examples/source-overrides/breeze_aura/source/animation.txt', 'utf8')
    const parsed = readBreezeAnimation(original)
    expect(Object.keys(parsed.animations)).toEqual(['animation'])
    expect(() => readBreezeAnimation(original + '{}')).toThrow('conflicting')
    expect(() => readBreezeAnimation('{} garbage')).toThrow()
    expect(() => readBreezeAnimation('{')).toThrow()
  })

  it('validates a ready-to-upload aura within the current engine limits', async () => {
    await expect(validateDecorationBundle(bundle)).resolves.toHaveProperty('sha512')
    expect(bundle).toMatchObject({ slot: 'aura', allowOutline: false })
    expect(bones).toHaveLength(64)
    expect(bones.flatMap((bone: any) => bone.cubes ?? [])).toHaveLength(150)
    expect(geometry['minecraft:geometry'][0].description).toMatchObject({ texture_width: 512, texture_height: 256, spectra_unlit: true })
    const source = json('creator-examples/source-overrides/breeze_aura/source/geo.json')
    const authoring = breezeGeometry(source, false)['minecraft:geometry'][0].bones
    const cubes = authoring.flatMap((bone: any) => bone.cubes ?? [])
    expect(cubes).toHaveLength(10)
    expect(Math.min(...cubes.map((cube: any) => cube.origin[1]))).toBe(2)
    expect(Math.max(...cubes.map((cube: any) => cube.origin[1] + cube.size[1]))).toBe(29)
    expect(bones[0].name).toBe('root')
  })

  it('shows exactly one complete frame, including at the frame and loop boundaries', () => {
    const colored = bones.filter((bone: any) => bone.name.startsWith('color_'))
    for (let step = 0; step < 90; step++) for (const delta of [0, .001, .5, .999]) {
      const time = (step + delta) / BREEZE_FRAMES
      const active = colored.filter((bone: any) => poseBone(animation, bone.name, time)!.scale[0] > .5)
      expect(active).toHaveLength(4)
      expect(active.flatMap((bone: any) => bone.cubes)).toHaveLength(10)
      for (const bone of colored) expect(poseBone(animation, bone.name, time)!.scale).toEqual(active.includes(bone) ? [1, 1, 1] : [0, 0, 0])
    }
    for (const time of [0, 3, 6, 90]) expect(poseBone(animation, 'color_0_clockwise_frame_00', time)!.scale).toEqual([1, 1, 1])
  })

  it('retains the two opposite continuous rotations and source root scale', () => {
    for (const time of [.1, .6, 1.5, 2.9]) {
      expect(poseBone(animation, 'clockwise', time)!.rotation[1]).toBeCloseTo(time / 3 * Math.PI * 2)
      expect(poseBone(animation, 'counterclockwise', time)!.rotation[1]).toBeCloseTo(-time / 3 * Math.PI * 2)
    }
    expect(poseBone(animation, 'breeze_aura', 1)!.scale).toEqual([1.1, 1, 1.05])
    expect(JSON.stringify(bundle.files['animations.json'])).not.toContain('anim_time_update')
  })

  it('keeps the larger atlas and reference UVs when creator projects are rebuilt', () => {
    const previous = json(directory + '/breeze_aura.bbmodel')
    const rebuilt = projectFromExport('breeze_aura', geometry, bundle.files['animations.json'], readFileSync(directory + '/export/texture.png'), previous)
    expect(rebuilt.resolution).toEqual({ width: 512, height: 256 })
    expect(rebuilt.textures[0]).toMatchObject({ width: 512, height: 256, uv_width: 512, uv_height: 256 })
    expect(rebuilt.elements.filter((cube: any) => cube.export === false)).toEqual(previous.elements.filter((cube: any) => cube.export === false))
    const authoring = json(directory + '/breeze_aura-authoring.bbmodel')
    expect(authoring.elements.filter((cube: any) => cube.export !== false)).toHaveLength(10)
  })

  it('preserves sampled source pixels and transparency; colors never tint the reference skin', async () => {
    const original = await texture('creator-examples/source-overrides/breeze_aura/source/wind.png')
    const atlas = await texture(directory + '/export/texture.png')
    for (let frame = 0; frame < BREEZE_FRAMES; frame++) for (let row = 0; row < 64; row++) {
      const sourceAt = (Math.floor(frame * 128 / BREEZE_FRAMES) * 64 + row) * 128 * 4
      const destination = ((Math.floor(frame / 4) * 64 + row) * 512 + frame % 4 * 128) * 4
      expect(atlas.data.slice(destination, destination + 512)).toEqual(original.data.slice(sourceAt, sourceAt + 512))
    }
    const parsed = parseGeometry(geometry), ownership = channelMap(parsed, atlas.width, atlas.height)
    expect(ownership.shared).toBe(0)
    const seen = new Set<number>()
    for (let i = 0; i < ownership.map.length; i++) {
      if (ownership.map[i]! >= 0 && atlas.data[i * 4 + 3]) seen.add(ownership.map[i]!)
      if (i % 512 >= 384 && Math.floor(i / 512) >= 192) expect(ownership.map[i]).toBe(-1)
    }
    expect([...seen].sort()).toEqual([0, 1])
  })

  it('renders the aura on MakotoPD with finite geometry and produces optional previews', async () => {
    const skin = await texture('public/skins/makotopd-c99628852983.png')
    const source = { slot: 'aura', files: bundle.files, textures: { 'texture.png': await texture(directory + '/export/texture.png'), 'emissive.png': await texture(directory + '/export/emissive.png') }, model: 'slim' as const }
    const faces = decorationRenderFaces(source, catalogPose('aura'))
    expect(faces.flatMap(face => face.corners.flat()).every(Number.isFinite)).toBe(true)
    const result = renderCatalogDecoration(skin, source, 512)
    const plain = renderCatalogDecoration(skin, { ...source, files: { ...bundle.files, 'geometry.json': { 'minecraft:geometry': [{ ...geometry['minecraft:geometry'][0], bones: [bones[0]] }] } } }, 512)
    expect(result.data).not.toEqual(plain.data)
    if (process.env.SPECTRA_EXAMPLE_PREVIEWS) {
      const png = await sharp(Buffer.from(result.data), { raw: { width: 512, height: 512, channels: 4 } }).png().toBuffer()
      writeFileSync(directory + '/preview.png', png)
      const frames: Buffer[] = []
      for (let frame = 0; frame < 45; frame++) {
        const snapshot = Object.fromEntries([...animation.bones.keys()].map(name => {
          const value = poseBone(animation, name, (frame + .5) / 15)!
          return [name, { rotation: value.rotation.map(r => r * 180 / Math.PI), scale: value.scale }]
        }))
        const still = { ...source, files: { ...source.files, 'animations.json': { animations: { idle: { loop: true, animation_length: 1, bones: snapshot } } } } }
        frames.push(Buffer.from(renderCatalogDecoration(skin, still, 320).data))
      }
      writeFileSync(directory + '/animation.gif', await sharp(Buffer.concat(frames), { raw: { width: 320, height: 320 * 45, channels: 4, pageHeight: 320 } }).flatten({ background: '#19212e' }).gif({ loop: 0, delay: 67 }).toBuffer())
    }
  }, 60_000)
})
