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
    const path = url.replace('/api/catalog/decorations/assets/', 'server/assets/cosmetics/').replace(/\/api\/catalog\/decorations\/files\/[a-f0-9]{128}\//, 'server/assets/cosmetics/fox_tail/')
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

describe('decoration options in the live preview', () => {
  it('changing options of an uploaded decoration reuses its downloaded files', async () => {
    assets()
    const upload = { id: 'upload', slot: 'tail', assetUrl: `/api/catalog/decorations/files/${'c'.repeat(128)}/bundle.spectra-cosmetic`, assetFiles: ['geometry.json', 'animations.json', 'texture.png'] }
    for (const color of ['#112233', '#445566', '#778899']) {
      const { root } = skin()
      const worn = await wearCosmetic({ ...upload, settings: { outline: true, colors: { outline: color } } }, root)
      worn.update(1)
      worn.remove()
    }
    const downloads = vi.mocked(fetch).mock.calls.map(([url]) => String(url))
    expect(downloads.filter(url => url.endsWith('/geometry.json'))).toHaveLength(1)
    expect(vi.mocked(THREE.TextureLoader.prototype.loadAsync)).toHaveBeenCalledTimes(1)
  })

  const meshes = (root: THREE.Object3D) => {
    const found: THREE.Mesh[] = []
    root.traverse(node => { if (node instanceof THREE.Mesh) found.push(node) })
    return found
  }

  it('outline adds one inked hull per mesh, in the chosen color', async () => {
    assets()
    const plain = skin()
    const before = meshes(plain.root).length
    ;(await wearCosmetic({ id: 'fox_tail', slot: 'tail' }, plain.root)).update(0)
    const solid = meshes(plain.root).length - before
    const inked = skin()
    ;(await wearCosmetic({ id: 'fox_tail', slot: 'tail', settings: { outline: true, colors: { outline: '#ffffff' } } }, inked.root)).update(0)
    const hulls = meshes(inked.root).filter(mesh => (mesh.material as THREE.MeshBasicMaterial).side === THREE.BackSide)
    expect(hulls).toHaveLength(solid)
    expect((hulls[0]!.material as THREE.MeshBasicMaterial).color.getHexString()).toBe('ffffff')
  })

  it('ignores an outline a decoration does not offer', async () => {
    assets()
    const { root } = skin()
    await wearCosmetic({ id: 'wisp', slot: 'companion', settings: { outline: true } }, root)
    expect(meshes(root).some(mesh => (mesh.material as THREE.MeshBasicMaterial).side === THREE.BackSide)).toBe(false)
  })

  it('a style hides its bones and a matte style drops the glow', async () => {
    assets()
    const crowned = skin()
    await wearCosmetic({ id: 'crystal_crown', slot: 'head' }, crowned.root)
    const band = skin()
    const worn = await wearCosmetic({ id: 'crystal_crown', slot: 'head', settings: { variant: 'band' } }, band.root)
    worn.update(1)
    const visible = (root: THREE.Object3D) => meshes(root).filter((mesh) => {
      let node: THREE.Object3D | null = mesh
      while (node) { if (!node.visible) return false; node = node.parent }
      return true
    }).length
    expect(visible(band.root)).toBeLessThan(visible(crowned.root))

    const glowing = skin()
    await wearCosmetic({ id: 'moth_wings', slot: 'back' }, glowing.root)
    const matte = skin()
    await wearCosmetic({ id: 'moth_wings', slot: 'back', settings: { variant: 'matte' } }, matte.root)
    const additive = (root: THREE.Object3D) => meshes(root).filter(mesh => (mesh.material as THREE.Material).blending === THREE.AdditiveBlending).length
    expect(additive(glowing.root)).toBeGreaterThan(0)
    expect(additive(matte.root)).toBe(0)
  })

  it('moves a companion to the other shoulder', async () => {
    assets()
    const where = async (side?: 'left' | 'right') => {
      const { root } = skin()
      const worn = await wearCosmetic({ id: 'wisp', slot: 'companion', settings: side ? { side } : {} }, root)
      worn.update(0)
      root.updateWorldMatrix(true, true)
      return new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3()).x
    }
    const left = await where()
    const right = await where('right')
    expect(left).toBeGreaterThan(4)
    expect(right).toBeCloseTo(-left, 1)
  })

  it('plays its own entrance clip once, then returns to idle', async () => {
    assets()
    const { root } = skin()
    const worn = await wearCosmetic('moth_wings', root)
    expect(worn.play('missing', 0)).toBe(false)
    const pose = () => {
      const angles: string[] = []
      root.traverse(node => angles.push(`${node.position.toArray().map(v => v.toFixed(3))}:${node.rotation.toArray().slice(0, 3).map(v => Number(v).toFixed(3))}`))
      return angles.join('|')
    }
    worn.update(10.2)
    const idle = pose()
    expect(worn.play('hop', 10)).toBe(true)
    worn.update(10.2)
    expect(pose()).not.toBe(idle)
    worn.update(30)
    worn.update(10.2)
    expect(pose()).toBe(idle)
  })
})
