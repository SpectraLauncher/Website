import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Box3, DataTexture, Group, Scene, TextureLoader } from 'three'
import { wearCosmetic, type SkinParts } from '../../app/lib/decorations/cosmeticModel'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function worn(id: string, slot: string, hash: string) {
  const folder = `creator-examples/blockbench/${id}/export/`
  vi.spyOn(TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(readFileSync(folder + url.split('/').at(-1)!), { status: 200 })))
  const scene = new Scene(), player = new Group(), anchor = new Group() as SkinParts
  scene.add(player); player.add(anchor); anchor.position.y = 24
  for (const name of ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg', 'cape'] as const) { anchor[name] = new Group(); player.add(anchor[name]) }
  anchor.cape.position.set(0, 24, -2)
  const effect = await wearCosmetic({ id, slot, allowOutline: false, assetUrl: `/api/catalog/decorations/files/${hash.repeat(128)}/bundle.spectra-cosmetic`, assetFiles: ['geometry.json', 'animations.json', 'texture.png'] }, anchor)
  return { scene, player, anchor, effect }
}

describe('worn decoration scene integration', () => {
  it('loads the large Blub on the head and keeps its animated hierarchy intact', async () => {
    const { anchor, effect } = await worn('head_blub', 'head', 'c')
    for (const time of [0, 1, 3.5, 8, 14.5]) effect.update(time)
    expect(anchor.head.children).toHaveLength(1)
    expect(new Box3().setFromObject(anchor.head).isEmpty()).toBe(false)
    effect.remove()
    expect(anchor.head.children).toHaveLength(0)
  })
  it.each(['fire_cloak_overlay', 'christmas_cape_lights'])('moves %s with the same cape joint and removes it cleanly', async (id) => {
    const { anchor, effect } = await worn(id, 'cape', id === 'fire_cloak_overlay' ? 'a' : 'd')
    effect.update(.2)
    expect(anchor.cape.children).toHaveLength(1)
    const original = new Box3().setFromObject(anchor.cape).getCenter(new Group().position).clone()
    anchor.cape.rotation.x = .5
    effect.update(.4)
    const tilted = new Box3().setFromObject(anchor.cape).getCenter(new Group().position)
    expect(tilted.z).not.toBeCloseTo(original.z)
    effect.remove()
    expect(anchor.cape.children).toHaveLength(0)
  })
  it('moves the walking pet in world space, grounds its animated feet and removes the entire rig', async () => {
    const { scene, player, effect } = await worn('walking_blub', 'pet', 'b')
    effect.update(0)
    const pet = effect.objects![0]!
    expect(pet.parent).toBe(scene)
    const initial = pet.position.clone()
    player.position.x = 8
    for (let frame = 1; frame <= 20; frame++) effect.update(frame / 60)
    expect(pet.position.x).toBeGreaterThan(initial.x)
    expect(pet.position.x).toBeLessThan(initial.x + 8)
    expect(new Box3().setFromObject(pet).min.y).toBeCloseTo(0)
    effect.remove()
    expect(scene.children).toEqual([player])
  })
})
