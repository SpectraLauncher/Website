import { describe, expect, it } from 'vitest'
import * as three from 'three'
import { glowMaterial } from '../../app/lib/decorations/cosmeticModel'

describe('glowMaterial', () => {
  it('keeps a glowing texel at its own colour instead of adding it to the lit base', () => {
    const material = glowMaterial(three, new three.Texture())
    expect(material.blending).toBe(three.CustomBlending)
    expect(material.blendEquation).toBe(three.MaxEquation)
    expect(material.alphaTest).toBeGreaterThan(0)
  })
})
