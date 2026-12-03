import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { BLUB_MOUNTS, cemExpression, convertBlub } from '../../tools/lib/blub-resource-pack.mjs'
import { compileMolang } from '../../app/lib/decorations/molang'
import { bakeTints, channelMap, parseAnimation, parseGeometry, poseBone } from '../../app/lib/decorations/bedrock'

const root = 'creator-examples/source-overrides/blub-resource-pack/'
const jem = JSON.parse(readFileSync(root + 'cat.jem', 'utf8'))
const context = { animTime: 0, lifeTime: 0, distanceMoved: 0, moveSpeed: 0 }

describe('Dungeons II Blub adaptation', () => {
  it('translates nested CEM conditions and radian trigonometry through the existing interpreter', () => {
    const expression = compileMolang(cemExpression('if(is_sitting,0.5,if(is_on_ground,sin(age*0.1)*0.2,0))'))
    expect(expression({ ...context, variables: { is_sitting: 0, is_on_ground: 1, age: 5 } })).toBeCloseTo(Math.sin(.5) * .2)
    expect(expression({ ...context, variables: { is_sitting: 1 } })).toBe(.5)
    expect(expression({ ...context, variables: { is_sitting: 0, is_on_ground: 0 } })).toBe(0)
    expect(() => cemExpression('run_script(1)')).toThrow('Unsupported CEM function')
  })

  it('retains the source proportions, ear hierarchy, mirror and flat tag without a separate face', () => {
    for (const mount of BLUB_MOUNTS) {
      const { bones } = convertBlub(jem, mount, compileMolang)
      expect(bones).toHaveLength(11)
      expect(bones.flatMap((bone: any) => bone.cubes)).toHaveLength(8)
      const body = bones.find((bone: any) => bone.name === 'blub_body')
      expect(body.cubes[0].size).toEqual([10, 7, 10])
      expect(body.cubes[0].inflate).toBe(.01)
      expect(bones.find((bone: any) => bone.name === 'left_ear').parent).toBe('blub_body')
      expect(bones.find((bone: any) => bone.name === 'left_ear').cubes[0].mirror).toBe(true)
      expect(Object.keys(bones.find((bone: any) => bone.name === 'tag').cubes[0].uv)).toEqual(['up'])
      expect(bones.some((bone: any) => /eye|mouth/.test(bone.name))).toBe(false)
    }
  })

  it('copies every original texel and preserves its color with the default white tint', async () => {
    const source = await sharp(readFileSync(root + 'texture.png')).ensureAlpha().raw().toBuffer()
    for (const [id] of BLUB_MOUNTS) {
      const path = `creator-examples/blockbench/${id}/export/`
      const actual = await sharp(readFileSync(path + 'texture.png')).ensureAlpha().raw().toBuffer()
      for (let y = 0; y < 32; y++) expect(actual.subarray(y * 128 * 4, (y * 128 + 64) * 4)).toEqual(source.subarray(y * 64 * 4, (y + 1) * 64 * 4))
      const geometry = JSON.parse(readFileSync(path + 'geometry.json', 'utf8'))
      const tints = JSON.parse(readFileSync(path + 'channels.json', 'utf8'))
      expect(tints).toEqual([{ label: 'Tint', default: '#ffffff' }])
      const result = Buffer.from(actual)
      bakeTints(result, channelMap(parseGeometry(geometry), 128, 128).map, ['#ffffff'])
      expect(result).toEqual(actual)
    }
  })

  it('bakes the source ear motion and alternating gait into finite, seamless clips', () => {
    const { animations } = convertBlub(jem, BLUB_MOUNTS[3], compileMolang)
    const file = { animations }
    const idle = parseAnimation(file, 'idle')!, walk = parseAnimation(file, 'walk')!
    expect(poseBone(idle, 'right_ear', .5)!.rotation[0]).toBeCloseTo(-Math.sin(1) * .2, 3)
    expect(poseBone(idle, 'blub_body', .5)!.position[1]).toBeCloseTo(-Math.sin(1) * .2, 3)
    const front = poseBone(walk, 'leg1', .4)!.rotation[0]
    expect(front).not.toBe(0)
    expect(poseBone(walk, 'leg3', .4)!.rotation[0]).toBeCloseTo(front)
    expect(poseBone(walk, 'leg2', .4)!.rotation[0]).toBeCloseTo(-front)
    for (const clip of [idle, walk]) for (const name of clip.bones.keys()) {
      const first = poseBone(clip, name, 0)!, last = poseBone(clip, name, clip.length - .0001)!
      const a = [...first.position, ...first.scale, ...first.rotation], b = [...last.position, ...last.scale, ...last.rotation]
      expect(b.every(Number.isFinite)).toBe(true)
      for (let i = 0; i < a.length; i++) expect(b[i]).toBeCloseTo(a[i]!, 3)
    }
  })
})
