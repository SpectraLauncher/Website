import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { bakeTints, channelMap, parseGeometry } from '../../app/lib/decorations/bedrock'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'

const root = 'server/assets/cosmetics/wisp/'
const json = (name: string) => JSON.parse(readFileSync(root + name, 'utf8'))
const pixels = (path: string) => sharp(path).ensureAlpha().raw().toBuffer()

describe('Wisp tint texture', () => {
  it('keeps its animated parts and three cubes, with one unshared tint channel', async () => {
    const geometry = json('geometry.json'), source = JSON.parse(readFileSync('tools/assets/wisp/original-geometry.json', 'utf8'))
    const bones = parseGeometry(geometry), ownership = channelMap(bones, 64, 64)
    expect(ownership.shared).toBe(0)
    expect(bones.filter(bone => bone.positions.length).map(bone => bone.channel)).toEqual([0, 0])
    expect(geometry['minecraft:geometry'][0].bones.flatMap((bone: any) => bone.cubes)).toEqual(source['minecraft:geometry'][0].bones.flatMap((bone: any) => bone.cubes))
    for (const original of source['minecraft:geometry'][0].bones) expect(geometry['minecraft:geometry'][0].bones.find((bone: any) => bone.name === original.name)).toMatchObject({ ...original, cubes: [] })
    const files = Object.fromEntries(['geometry.json','animations.json','channels.json','texture.png','emissive.png'].map(name => [name, name.endsWith('.png') ? readFileSync(root + name).toString('base64') : json(name)]))
    await expect(validateDecorationBundle({ format: 1, slot: 'companion', allowOutline: false, files })).resolves.toHaveProperty('sha512')
  })

  it('neutralizes both textures while preserving every alpha value and shading level', async () => {
    for (const name of ['texture.png','emissive.png']) {
      const source = await pixels('tools/assets/wisp/original-' + name), neutral = await pixels(root + name)
      expect(neutral.length).toBe(source.length)
      for (let at = 0; at < source.length; at += 4) {
        const brightness = Math.max(source[at]!, source[at+1]!, source[at+2]!)
        expect([...neutral.subarray(at,at+4)]).toEqual([brightness, brightness, brightness, source[at+3]])
      }
    }
    const texture = await pixels(root + 'texture.png'), values = new Set<number>()
    for (let at = 0; at < texture.length; at += 4) if (texture[at+3]) values.add(texture[at]!)
    expect(values.size).toBeGreaterThan(8)
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(180)
  })

  it('multiplies body and glow by the selected color without tinting transparency', async () => {
    const ownership = channelMap(parseGeometry(json('geometry.json')), 64, 64).map
    for (const name of ['texture.png','emissive.png']) {
      const source = await pixels(root + name), tinted = new Uint8ClampedArray(source)
      bakeTints(tinted, ownership, ['#ff4080'])
      let changed = 0
      for (let pixel = 0; pixel < ownership.length; pixel++) {
        const at = pixel*4, expected = ownership[pixel] === 0 ? [source[at], Math.round(source[at+1]! * 64/255), Math.round(source[at+2]! * 128/255), source[at+3]] : [...source.subarray(at,at+4)]
        expect([...tinted.subarray(at,at+4)]).toEqual(expected)
        if (source[at+3] && source[at+1] !== tinted[at+1]) changed++
      }
      expect(changed).toBeGreaterThan(100)
    }
  })
})
