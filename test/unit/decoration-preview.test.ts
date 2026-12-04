import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { wearCosmetic, type SkinParts } from '../../app/lib/decorations/cosmeticModel'
import { parseGeometry } from '../../app/lib/decorations/bedrock'

describe('outline hulls', () => {
  const corners = (positions: number[]) => {
    const seen = new Map<string, number>()
    for (let i = 0; i < positions.length; i += 3) {
      const key = positions.slice(i, i + 3).map(v => v.toFixed(4)).join(',')
      seen.set(key, (seen.get(key) ?? 0) + 1)
    }
    return seen
  }
  const facesOut = (positions: number[], normals: number[]) => {
    for (let i = 0; i < positions.length; i += 12) {
      const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromArray(positions, i + k * 3))
      const winding = new THREE.Vector3().subVectors(b!, a!).cross(new THREE.Vector3().subVectors(c!, a!)).normalize()
      expect(winding.dot(new THREE.Vector3().fromArray(normals, i))).toBeGreaterThan(0.99)
    }
  }
  const cube = (extra: Record<string, unknown>) => ({ 'minecraft:geometry': [{ description: { texture_width: 64, texture_height: 64 }, bones: [{ name: 'tail', pivot: [0, 12, 2], cubes: [{ origin: [-1, 10, 2], size: [2, 3, 4], uv: [0, 0], rotation: [20, 10, 0], pivot: [0, 12, 2], ...extra }] }] }] })

  it('grows whole cubes so every hull corner joins three faces', () => {
    for (const file of ['fox_tail', 'moth_wings', 'crystal_crown', 'wisp']) {
      const geometry = JSON.parse(readFileSync(`server/assets/cosmetics/${file}/geometry.json`, 'utf8'))
      for (const bone of parseGeometry(geometry, 0.2)) {
        if (!bone.positions.length) continue
        expect(bone.positions.length % 72, `${file}/${bone.name}`).toBe(0)
        for (const [corner, count] of corners(bone.positions)) expect(count % 3, `${file}/${bone.name} ${corner}`).toBe(0)
      }
    }
  })

  it('keeps faces pointing out, also for mirrored cubes and faces without texture', () => {
    for (const extra of [{}, { mirror: true }]) {
      const [plain] = parseGeometry(cube(extra))
      const [hull] = parseGeometry(cube(extra), 0.2)
      facesOut(plain!.positions, plain!.normals)
      facesOut(hull!.positions, hull!.normals)
    }
    const partial = cube({ uv: { north: { uv: [0, 0], uv_size: [2, 3] } } })
    expect(parseGeometry(partial)[0]!.positions).toHaveLength(12)
    expect(parseGeometry(partial, 0.2)[0]!.positions).toHaveLength(72)
  })
})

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
  it('blends translucent cube pets while keeping ordinary decorations in the cutout pass', async () => {
    vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new THREE.Texture())
    for (const [id,hash,transparent] of [['original_baby_slime','1',true],['original_baby_sulfur_cube','2',true],['original_little_spider','3',false]] as const) {
      vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`creator-examples/blockbench/${id}/export/${url.split('/').at(-1)}`, 'utf8')) })))
      const {root}=skin()
      const worn=await wearCosmetic({id,slot:'headpet',assetUrl:`/api/catalog/decorations/files/${hash.repeat(128)}/bundle.spectra-cosmetic`,assetFiles:['geometry.json','animations.json','texture.png','emissive.png'],allowOutline:false},root)
      const materials:THREE.MeshBasicMaterial[]=[]
      root.traverse(node=>{if(node instanceof THREE.Mesh){const material=node.material as THREE.MeshBasicMaterial;if(material.blending!==THREE.AdditiveBlending)materials.push(material)}})
      expect(materials.length).toBeGreaterThan(0)
      for(const material of materials){expect(material.transparent,id).toBe(transparent);expect(material.depthWrite,id).toBe(!transparent);expect(material.alphaTest,id).toBe(transparent?.001:.1)}
      worn.remove()
    }
  })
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
