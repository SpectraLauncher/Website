import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { authoredSide, mirrorGeometry, parseGeometry } from '../../app/lib/decorations/bedrock'
import { presentationFor } from '../../app/lib/decorations/presentation'
import { decorationCapabilities, decorationLook, decorationSideLabel, validateDecorationSettings } from '../../shared/utils/decoration-options'

const builtin = (id: string) => JSON.parse(readFileSync(`server/assets/cosmetics/${id}/geometry.json`, 'utf8'))
const geometry = (bones: unknown[]) => ({ 'minecraft:geometry': [{ description: { texture_width: 16, texture_height: 16 }, bones }] })
// A band around the right arm, turned a little, as a creator would export it.
const band = geometry([
  { name: 'rightArm', pivot: [-5, 22, 0] },
  { name: 'band', parent: 'rightArm', pivot: [-5, 22, 0], rotation: [0, 10, 5], cubes: [{ origin: [-8, 12, -2], size: [4, 2, 4], uv: [0, 0] }] },
])
const xs = (positions: number[]) => positions.filter((_, i) => i % 3 === 0)

describe('decoration sides', () => {
  it('reads the side a model was made for from the limb it follows or where its cubes sit', () => {
    expect(authoredSide(band)).toBe('right')
    expect(authoredSide(builtin('wisp'))).toBe(decorationCapabilities({ id: 'wisp', builtinId: 'wisp', slot: 'companion' }).sides[0])
    expect(authoredSide(builtin('crystal_crown'))).toBeUndefined()
    expect(authoredSide(geometry([{ name: 'body', pivot: [0, 24, 0] }, { name: 'pet', parent: 'body', cubes: [{ origin: [5, 24, 0], size: [3, 3, 3] }] }]))).toBe('left')
    expect(authoredSide(geometry([{ name: 'leftArm' }, { name: 'rightArm' }]))).toBeUndefined()
    expect(authoredSide(null)).toBeUndefined()
  })

  it('moves an arm decoration to the other arm as its mirror image', () => {
    const [arm, ring] = parseGeometry(mirrorGeometry(band), 0, true)
    expect(arm!.part).toBe('leftArm')
    expect(ring!.pivot[0]).toBe(5)
    expect(ring!.rotation[1]).toBeCloseTo(-10 * Math.PI / 180)
    const [, authored] = parseGeometry(band)
    expect(Math.min(...xs(ring!.positions))).toBeCloseTo(-Math.max(...xs(authored!.positions)))
    // Every face still points out of the cube.
    expect(ring!.normals).toHaveLength(authored!.normals.length)
  })

  it('mirroring twice gives the authored model back', () => {
    for (const file of [band, builtin('wisp'), builtin('moth_wings')]) {
      const twice = parseGeometry(mirrorGeometry(mirrorGeometry(file)))
      parseGeometry(file).forEach((bone, index) => {
        expect(twice[index]!.part).toBe(bone.part)
        twice[index]!.positions.forEach((value, i) => expect(value).toBeCloseTo(bone.positions[i]!))
        expect(twice[index]!.uvs).toEqual(bone.uvs)
      })
    }
  })

  it('offers both sides only for uploaded companions and arm decorations whose side is known', () => {
    expect(decorationCapabilities({ id: 'pet', slot: 'companion', side: 'right' }).sides).toEqual(['right', 'left'])
    expect(decorationCapabilities({ id: 'band', slot: 'arms', side: 'left' }).sides).toEqual(['left', 'right'])
    expect(decorationCapabilities({ id: 'book', slot: 'companion' }).sides).toEqual([])
    expect(decorationCapabilities({ id: 'hat', slot: 'head', side: 'left' }).sides).toEqual([])
    const arm = { id: 'band', slot: 'arms', side: 'right' as const }
    expect(validateDecorationSettings(arm, { side: 'right' })).toEqual({})
    expect(validateDecorationSettings(arm, { side: 'left' })).toEqual({ side: 'left' })
    expect(decorationLook(arm, { side: 'left' })).toEqual({ mirror: true })
    expect(() => validateDecorationSettings({ id: 'book', slot: 'companion' }, { side: 'left' })).toThrow(/side/)
    expect(decorationSideLabel('arms', 'left')).toBe('Left arm')
    expect(decorationSideLabel('companion', 'right')).toBe('Right side')
  })

  it('presents an arm decoration from the side of the arm wearing it', () => {
    const right = presentationFor('arms', -1)!, left = presentationFor('arms', 1)!
    expect(presentationFor('arms')).toEqual(right)
    expect(left.azimuth).toBe(-right.azimuth)
    expect(right.reaction!.pose.rightArm).toBeDefined()
    expect(left.reaction!.pose.leftArm).toEqual([-36, 0, 18])
  })
})
