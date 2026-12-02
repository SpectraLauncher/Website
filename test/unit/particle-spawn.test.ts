import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sphereParticleSpawn } from '../../app/lib/decorations/particleSpawn'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'

const offset: [number, number, number] = [1, 1.4, -2]
describe('enchant particles drawn toward the player', () => {
  it('starts on the shell and approaches its offset centre from every direction', () => {
    for (let n = 0; n < 20; n++) {
      const { position, direction } = sphereParticleSpawn({ offset, radius: 1.2, surface_only: true, direction: 'inwards' }, [n / 20, (n + .5) / 20, .1])
      const relative = position.map((value, i) => value - offset[i]!)
      expect(Math.hypot(...relative)).toBeCloseTo(1.2)
      expect(Math.hypot(...direction)).toBeCloseTo(1)
      expect(relative.reduce((sum, value, i) => sum + value * direction[i]!, 0)).toBeCloseTo(-1.2)
      expect(Math.hypot(...relative.map((value, i) => value + direction[i]! * .8))).toBeCloseTo(.4)
    }
  })
  it('keeps vector directions and volume spawns while supporting outward and zero-radius emitters', () => {
    const sample: [number, number, number] = [.2, .4, .125]
    const vector = sphereParticleSpawn({ offset, radius: 2, direction: [0, 3, 0] }, sample)
    expect(vector.direction).toEqual([0, 1, 0])
    expect(Math.hypot(...vector.position.map((value, i) => value - offset[i]!))).toBeCloseTo(1)
    const inward = sphereParticleSpawn({ offset, radius: 2, direction: 'inwards' }, sample)
    expect(sphereParticleSpawn({ offset, radius: 2, direction: 'outwards' }, sample).direction).toEqual(inward.direction.map(value => -value))
    expect(sphereParticleSpawn({ offset, radius: 0, direction: 'inwards' }, sample)).toEqual({ position: offset, direction: [0, 0, 0] })
  })
  it('accepts supported Bedrock radial emitters and rejects misspelled directions and invalid shells', async () => {
    const json = JSON.parse(readFileSync('server/assets/cosmetics/stardust_aura/particle.json', 'utf8'))
    const sphere = json.particle_effect.components['minecraft:emitter_shape_sphere']
    const bundle = { format: 1, slot: 'particles', files: { 'particle.json': json, 'particle.png': readFileSync('server/assets/cosmetics/stardust_aura/particle.png').toString('base64') } }
    for (const direction of ['inwards', 'outwards', undefined]) {
      sphere.direction = direction; sphere.surface_only = true
      await expect(validateDecorationBundle(bundle)).resolves.toHaveProperty('sha512')
    }
    sphere.direction = 'inward'
    await expect(validateDecorationBundle(bundle)).rejects.toMatchObject({ statusCode: 400 })
    sphere.direction = 'inwards'; sphere.surface_only = 'true'
    await expect(validateDecorationBundle(bundle)).rejects.toMatchObject({ statusCode: 400 })
  })
})
