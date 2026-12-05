import { describe, expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh } from 'three'
import { holdPlayerVisibility } from '../../app/lib/decorations/playerVisibility'

const hidesHead = { 'minecraft:geometry': [{ description: { identifier: 'geometry.test', spectra_hidden_parts: ['head'] }, bones: [] }] }

describe('holdPlayerVisibility', () => {
  it('hides only the skin meshes of a part built without skinview3d layers', () => {
    const head = new Group()
    const skin = new Mesh(new BoxGeometry())
    const overlay = new Mesh(new BoxGeometry())
    const decoration = new Group().add(new Mesh(new BoxGeometry()))
    head.add(skin, overlay, decoration)

    const held = holdPlayerVisibility({ head }, hidesHead)
    expect(head.visible).toBe(true)
    expect(decoration.visible).toBe(true)
    expect(skin.visible).toBe(false)
    expect(overlay.visible).toBe(false)

    held.remove()
    expect(skin.visible).toBe(true)
    expect(overlay.visible).toBe(true)
  })
})
