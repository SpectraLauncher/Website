import type { Group, Object3D, Texture } from 'three'
import { loadParticlePreview, wearParticlePreview } from './particlePreview'
import { parseGeometry, parseAnimation, poseBone, PART_PIVOT, type BedrockBone, type BedrockAnimation } from './bedrock'

export const COSMETICS_VERSION = '0.5.2'

export const COSMETICS = [
  { id: 'crystal_crown', slot: 'head' },
  { id: 'moth_wings', slot: 'back' },
  { id: 'fox_tail', slot: 'tail' },
  { id: 'wisp', slot: 'companion' },
  { id: 'stardust_aura', slot: 'particles' },
  { id: 'stardust_trail', slot: 'particles' },
] as const

export type CosmeticId = typeof COSMETICS[number]['id']
export type CosmeticSelection = CosmeticId | { id: string, slot: string, assetUrl?: string, assetFiles?: string[] }
export type CosmeticSlot = typeof COSMETICS[number]['slot']
export const COSMETIC_SLOTS: CosmeticSlot[] = ['particles', 'head', 'back', 'tail', 'companion']

/** The skin of a skinview3d player: a part per limb, y up. */
export type SkinParts = Object3D & Record<'head' | 'body' | 'rightArm' | 'leftArm' | 'rightLeg' | 'leftLeg', Object3D>

export interface WornCosmetic {
  /** Moves it to where it is `seconds` into its idle animation. */
  update: (seconds: number) => void
  remove: () => void
}

interface Files { bones: BedrockBone[], idle: BedrockAnimation | null, texture: Texture | null, emissive: Texture | null, particles: Awaited<ReturnType<typeof loadParticlePreview>> | null }
const files = new Map<string, Promise<Files>>()

function load(selection: CosmeticSelection): Promise<Files> {
  const source: { id: string, slot: string, assetUrl?: string, assetFiles?: string[] } = typeof selection === 'string' ? COSMETICS.find(item => item.id === selection)! : selection
  const { id, slot, assetUrl, assetFiles } = source
  const entry = slot === 'particles' ? 'particle.json' : 'geometry.json'
  const sourceUrl = assetUrl || `/api/catalog/decorations/assets/${id}/${entry}`
  const urlFor = (name: string) => sourceUrl.slice(0, sourceUrl.lastIndexOf('/') + 1) + name
  const custom = Boolean(assetUrl)
  if (custom && !/^\/api\/catalog\/decorations\/files\/[a-f0-9]{128}\/bundle\.spectra-cosmetic$/.test(sourceUrl)) throw new Error('Invalid decoration asset location')
  const has = (name: string) => custom ? assetFiles?.includes(name) === true : name !== 'emissive.png' || id !== 'fox_tail'
  const known = files.get(sourceUrl)
  if (known) return known
  const loading = (async () => {
    const three = await import('three')
    const json = async (name: string) => {
      const res = await fetch(urlFor(name))
      if (!res.ok) throw new Error(`Missing cosmetic asset: ${id}/${name}`)
      return await res.json()
    }
    const picture = async (name: string) => {
      const texture = await new three.TextureLoader().loadAsync(urlFor(name))
      texture.magFilter = texture.minFilter = three.NearestFilter
      texture.generateMipmaps = false
      texture.flipY = false
      texture.colorSpace = three.SRGBColorSpace
      return texture
    }
    const particleOnly = slot === 'particles'
    const [geometry, animations, particles] = await Promise.all([
      particleOnly ? null : json('geometry.json'),
      particleOnly || !has('animations.json') ? null : json('animations.json'),
      particleOnly ? loadParticlePreview(id, urlFor('particle.json'), custom) : null,
    ])
    return {
      bones: geometry ? parseGeometry(geometry) : [],
      idle: animations ? parseAnimation(animations, 'idle') : null,
      texture: geometry ? await picture('texture.png') : null,
      emissive: geometry && has('emissive.png') ? await picture('emissive.png') : null,
      particles,
    }
  })()
  if (!custom) files.set(sourceUrl, loading)
  // Tried again the next time it is put on.
  loading.catch(() => files.delete(sourceUrl))
  return loading
}

/** Puts a cosmetic on a skinview3d player, hung on the parts the game hangs it on. */
export async function wearCosmetic(selection: CosmeticSelection, skin: SkinParts, outline = false): Promise<WornCosmetic> {
  const three = await import('three')
  const { bones, idle, texture, emissive, particles } = await load(selection)
  const effect = particles ? await wearParticlePreview(particles, skin) : null

  const solid = new three.MeshBasicMaterial({ map: texture, side: three.DoubleSide, alphaTest: 0.1 })
  const ink = new three.MeshBasicMaterial({ color: 0x080a0c, side: three.BackSide })
  const glow = emissive && new three.MeshBasicMaterial({
    map: emissive, side: three.DoubleSide, transparent: true, depthWrite: false, blending: three.AdditiveBlending,
  })
  const geometries: { dispose: () => void }[] = []
  const roots: Group[] = []
  const groups = new Map<string, { outer: Group, inner: Group, bone: BedrockBone }>()

  for (const bone of bones) {
    const pivot = bone.part ? PART_PIVOT[bone.part] : bone.pivot
    const outer = new three.Group()
    const inner = new three.Group()
    outer.rotation.order = 'ZYX'
    inner.position.set(-pivot[0], -pivot[1], -pivot[2])
    outer.add(inner)
    if (bone.positions.length) {
      const geometry = new three.BufferGeometry()
      geometry.setAttribute('position', new three.Float32BufferAttribute(bone.positions, 3))
      geometry.setAttribute('uv', new three.Float32BufferAttribute(bone.uvs, 2))
      geometry.setAttribute('normal', new three.Float32BufferAttribute(bone.normals, 3))
      const faces = bone.positions.length / 12
      geometry.setIndex(Array.from({ length: faces }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)).flat())
      geometries.push(geometry)
      if (outline) {
        const hull = geometry.clone()
        const position = hull.getAttribute('position')
        const normal = hull.getAttribute('normal')
        for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i) + normal.getX(i) * 0.16, position.getY(i) + normal.getY(i) * 0.16, position.getZ(i) + normal.getZ(i) * 0.16)
        geometries.push(hull)
        inner.add(new three.Mesh(hull, ink))
      }
      inner.add(new three.Mesh(geometry, solid))
      if (glow) inner.add(new three.Mesh(geometry, glow))
    }
    groups.set(bone.name, { outer, inner, bone })
  }

  for (const { outer, bone } of groups.values()) {
    const parent = bone.parent ? groups.get(bone.parent) : undefined
    // A bone that follows a body part does so whatever it is nested in.
    if (parent && !bone.part) {
      parent.inner.add(outer)
      continue
    }
    const root = new three.Group()
    // The game's model space has y down and the front at -z.
    root.rotation.x = Math.PI
    // skinview3d turns the body around its middle, the game around the neck.
    if (bone.part === 'body') root.position.y = 12
    root.add(outer)
    roots.push(root)
    const part = bone.part && bone.part !== 'root' ? skin[bone.part] : skin
    part.add(root)
  }

  function update(seconds: number) {
    effect?.update(seconds)
    for (const { outer, bone } of groups.values()) {
      const at = bone.part ? [0, 0, 0] : bone.pivot
      const rest = bone.part ? [0, 0, 0] : bone.rotation
      const p = idle && poseBone(idle, bone.name, seconds)
      outer.position.set(at[0]! + (p?.position[0] ?? 0), at[1]! - (p?.position[1] ?? 0), at[2]! + (p?.position[2] ?? 0))
      outer.rotation.set(rest[0]! + (p?.rotation[0] ?? 0), rest[1]! + (p?.rotation[1] ?? 0), rest[2]! + (p?.rotation[2] ?? 0))
      const scale = p?.scale ?? [1, 1, 1]
      outer.visible = scale.some(s => s !== 0)
      outer.scale.set(scale[0]!, scale[1]!, scale[2]!)
    }
  }
  update(0)

  return {
    update,
    remove() {
      effect?.remove()
      for (const root of roots) root.removeFromParent()
      for (const geometry of geometries) geometry.dispose()
      solid.dispose()
      ink.dispose()
      glow?.dispose()
      if (typeof selection !== 'string' && selection.assetUrl) { texture?.dispose(); emissive?.dispose() }
    },
  }
}
