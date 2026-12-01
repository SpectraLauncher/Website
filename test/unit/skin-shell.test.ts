import { describe, expect, it } from 'vitest'
import { Box3, BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { PARTS, overlayInflate, partGeometry, type SkinModel } from '../../app/utils/mc/skin'

const shellSizes: Record<string, [number, number, number]> = {
  head: [9, 9, 9],
  body: [8.5, 12.5, 4.5],
  rightArm: [4.5, 12.5, 4.5],
  leftArm: [4.5, 12.5, 4.5],
  rightLeg: [4.5, 12.5, 4.5],
  leftLeg: [4.5, 12.5, 4.5]
}

describe.each<SkinModel>(['classic', 'slim'])('%s skin shells', (model) => {
  it.each(PARTS)('$id expands evenly around its base without moving the part', (part) => {
    const { size, position } = partGeometry(part, model)
    const inflate = overlayInflate(part.id)
    const baseGeometry = new BoxGeometry(...size)
    const outerGeometry = new BoxGeometry(size[0] + inflate, size[1] + inflate, size[2] + inflate)
    const base = new Mesh(baseGeometry, new MeshBasicMaterial())
    const outer = new Mesh(outerGeometry, new MeshBasicMaterial())
    base.position.set(...position)
    outer.position.set(...position)

    try {
      const baseBounds = new Box3().setFromObject(base)
      const outerBounds = new Box3().setFromObject(outer)
      const expectedSize = [...shellSizes[part.id]!] as [number, number, number]
      if (model === 'slim' && part.slimWidth) expectedSize[0] = 3.5

      expect(outerBounds.getSize(new Vector3()).toArray()).toEqual(expectedSize)
      expect(outerBounds.getCenter(new Vector3()).toArray()).toEqual(position)
      const perSide = part.id === 'head' ? 0.5 : 0.25
      for (const axis of ['x', 'y', 'z'] as const) {
        expect(baseBounds.min[axis] - outerBounds.min[axis]).toBe(perSide)
        expect(outerBounds.max[axis] - baseBounds.max[axis]).toBe(perSide)
      }
    } finally {
      baseGeometry.dispose()
      outerGeometry.dispose()
      base.material.dispose()
      outer.material.dispose()
    }
  })
})
