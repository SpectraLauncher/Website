import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { wearCosmetic, type SkinParts } from '../../app/lib/decorations/cosmeticModel'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
function skin() {
  const scene = new THREE.Scene()
  const root = new THREE.Group() as SkinParts
  for (const key of ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'] as const) { root[key] = new THREE.Group(); root.add(root[key]) }
  scene.add(root)
  return { scene, root }
}
function assets() {
  vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new THREE.Texture())
  return vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = url.replace('/api/catalog/decorations/assets/', 'server/assets/cosmetics/')
    return { ok: true, json: async () => JSON.parse(readFileSync(path, 'utf8')) }
  }))
}
describe('live decoration preview', () => {
  it('Wisp has no implicit particle emitter; removal releases its model', async () => {
    assets()
    const { scene, root } = skin()
    const before = root.children.length
    const effect = await wearCosmetic('wisp', root)
    effect.update(1)
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('particle'))).toBe(false)
    expect(root.children.length).toBeGreaterThan(before)
    effect.remove()
    expect(root.children).toHaveLength(before)
    expect(scene.children).toHaveLength(1)
  })
  it('switching or clearing particles removes all old sprites from the scene', async () => {
    assets()
    const { scene, root } = skin()
    const trail = await wearCosmetic('stardust_trail', root)
    trail.update(1)
    let sprites = 0
    scene.traverse(node => { if (node instanceof THREE.Sprite) sprites++ })
    expect(sprites).toBeGreaterThan(0)
    trail.remove()
    const aura = await wearCosmetic('stardust_aura', root)
    aura.update(2)
    aura.remove()
    sprites = 0
    scene.traverse(node => { if (node instanceof THREE.Sprite) sprites++ })
    expect(sprites).toBe(0)
    expect(scene.children).toHaveLength(1)
  })
})
