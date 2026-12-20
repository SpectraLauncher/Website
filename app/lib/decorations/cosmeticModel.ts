import type { Group, Object3D, Texture } from 'three'
import type { DecorationSlot } from '../../../shared/utils/decorations'
import { colorShift, resolveDecorationSettings, type DecorationSettings } from '../../../shared/utils/decoration-options'
import { loadParticlePreview, wearParticlePreview } from './particlePreview'
import { createPetFollower } from './follower'
import { holdPlayerVisibility } from './playerVisibility'
import { bakeTints, channelMap, mirrorGeometry, parseGeometry, parseAnimation, poseBone, PART_PIVOT, type BedrockBone, type BedrockAnimation } from './bedrock'
import type { DecorationVersionPreview } from '../../../shared/utils/decoration-version'

export const COSMETICS_VERSION = '0.7.2'

export const COSMETICS = [
  { id: 'crystal_crown', slot: 'head' },
  { id: 'moth_wings', slot: 'back' },
  { id: 'fox_tail', slot: 'tail' },
  { id: 'wisp', slot: 'companion' },
  { id: 'stardust_aura', slot: 'particles' },
  { id: 'stardust_trail', slot: 'particles' },
] as const

export type CosmeticId = typeof COSMETICS[number]['id']
export type CosmeticSelection = CosmeticId | { id: string, slot: string, builtinId?: string, assetUrl?: string, assetFiles?: string[], channels?: { label: string, default: string }[], allowOutline?: boolean, variants?: { id: string, label: string, hide?: string[] }[], side?: 'left' | 'right', cape?: import('../../../shared/utils/cape-design').CapeDesign, settings?: DecorationSettings, previewBundle?: DecorationVersionPreview }
export type CosmeticSlot = DecorationSlot
export const COSMETIC_SLOTS: CosmeticSlot[] = ['particles', 'head', 'hat', 'ears', 'face', 'headpet', 'back', 'arms', 'shoes', 'tail', 'companion', 'aura', 'cloak', 'cape', 'pet']


/** The skin of a skinview3d player: a part per limb, y up. */
export type SkinParts = Object3D & Record<'head' | 'body' | 'cape' | 'rightArm' | 'leftArm' | 'rightLeg' | 'leftLeg', Object3D>

export interface WornCosmetic {
  objects?: Object3D[]
  /** Moves it to where it is `seconds` into its idle animation, or into a clip it was told to play. */
  update: (seconds: number) => void
  /** Plays one of its own clips once from `seconds`, then returns to idle. False when it has no such clip. */
  play: (clip: string, seconds: number) => boolean
  remove: () => void
}

/** Pixels each cube grows by to make its outline. */
const OUTLINE_WIDTH = 0.2

interface Files { geometry: unknown, bones: BedrockBone[], hulls: BedrockBone[], idle: BedrockAnimation | null, clips: Map<string, BedrockAnimation>, texture: Texture | null, emissive: Texture | null, particles: Awaited<ReturnType<typeof loadParticlePreview>> | null }
const files = new Map<string, Promise<Files>>()
const previews = new WeakMap<DecorationVersionPreview, Promise<Files>>()

function load(selection: CosmeticSelection): Promise<Files> {
  const source: { id: string, slot: string, assetUrl?: string, assetFiles?: string[], previewBundle?: DecorationVersionPreview } = typeof selection === 'string' ? COSMETICS.find(item => item.id === selection)! : selection
  const { id, slot, assetUrl, assetFiles, previewBundle } = source
  const entry = slot === 'particles' ? 'particle.json' : 'geometry.json'
  const sourceUrl = assetUrl || `/api/catalog/decorations/assets/${id}/${entry}`
  const urlFor = (name: string) => sourceUrl.slice(0, sourceUrl.lastIndexOf('/') + 1) + name
  const custom = Boolean(assetUrl || previewBundle)
  if (custom && !previewBundle && !/^\/api\/catalog\/decorations\/files\/[a-f0-9]{128}\/bundle\.spectra-cosmetic$/.test(sourceUrl)) throw new Error('Invalid decoration asset location')
  const has = (name: string) => previewBundle ? name in previewBundle.bundle.files : custom ? assetFiles?.includes(name) === true : name !== 'emissive.png' || id !== 'fox_tail'
  const known = previewBundle ? previews.get(previewBundle) : files.get(sourceUrl)
  if (known) return known
  const loading = (async () => {
    const three = await import('three')
    const json = async (name: string) => {
      if (previewBundle) return previewBundle.bundle.files[name]
      const res = await fetch(urlFor(name))
      if (!res.ok) throw new Error(`Missing cosmetic asset: ${id}/${name}`)
      return await res.json()
    }
    const picture = async (name: string) => {
      const texture = await new three.TextureLoader().loadAsync(previewBundle ? `data:image/png;base64,${previewBundle.bundle.files[name]}` : urlFor(name))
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
      particleOnly ? previewBundle ? { id, textureUrl: `data:image/png;base64,${previewBundle.bundle.files['particle.png']}`, custom: true, file: previewBundle.bundle.files['particle.json'] } : loadParticlePreview(id, urlFor('particle.json'), custom) : null,
    ])
    const clips = new Map<string, BedrockAnimation>()
    for (const name of Object.keys(animations?.animations ?? {}).map(key => key.split('.').at(-1)!)) {
      const clip = name === 'idle' ? null : parseAnimation(animations, name)
      if (clip) clips.set(name, clip)
    }
    return {
      geometry,
      bones: geometry ? parseGeometry(geometry) : [],
      hulls: geometry ? parseGeometry(geometry, OUTLINE_WIDTH) : [],
      idle: animations ? parseAnimation(animations, 'idle') : null,
      clips,
      texture: geometry ? await picture('texture.png') : null,
      emissive: geometry && has('emissive.png') ? await picture('emissive.png') : null,
      particles,
    }
  })()
  // Uploaded bundles live at a hash URL, so their files never change and every rebuild (each color change) reuses them.
  if (previewBundle) previews.set(previewBundle, loading)
  else files.set(sourceUrl, loading)
  // Tried again the next time it is put on.
  loading.catch(() => previewBundle ? previews.delete(previewBundle) : files.delete(sourceUrl))
  return loading
}

type Rgb = [number, number, number]
type Shift = ((rgb: Rgb) => Rgb) | null

function pixels(image: unknown) {
  const source = image as (CanvasImageSource & { width: number, height: number }) | undefined
  if (!source?.width || typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(source, 0, 0)
  return { canvas, context, data: context.getImageData(0, 0, canvas.width, canvas.height) }
}

/**
 * Copies of the textures with each color channel moved, split by the emissive mask,
 * and with every color_<n> channel's texels multiplied by its color.
 */
async function recolor(texture: Texture | null, emissive: Texture | null, base: Shift, glow: Shift, tints: { bones: BedrockBone[], colors: string[] } | null) {
  if (!texture || (!base && !glow && !tints)) return null
  const color = pixels(texture.image)
  if (!color) return null
  const three = await import('three')
  const light = emissive ? pixels(emissive.image) : null
  const mask = light && light.canvas.width === color.canvas.width && light.canvas.height === color.canvas.height ? light.data.data : null
  const apply = (data: Uint8ClampedArray, pick: (index: number) => Shift) => {
    for (let i = 0; i < data.length; i += 4) {
      const move = pick(i)
      if (!move || data[i + 3] === 0) continue
      const [r, g, b] = move([data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255])
      data[i] = Math.round(r * 255)
      data[i + 1] = Math.round(g * 255)
      data[i + 2] = Math.round(b * 255)
    }
  }
  apply(color.data.data, i => mask && mask[i + 3]! >= 128 ? glow : base)
  if (tints) bakeTints(color.data.data, channelMap(tints.bones, color.canvas.width, color.canvas.height).map, tints.colors)
  color.context.putImageData(color.data, 0, 0)
  if (light && glow) apply(light.data.data, () => glow)
  if (light && tints) bakeTints(light.data.data, channelMap(tints.bones, light.canvas.width, light.canvas.height).map, tints.colors)
  if (light && (glow || tints)) light.context.putImageData(light.data, 0, 0)
  const wrap = (canvas: HTMLCanvasElement) => {
    const result = new three.CanvasTexture(canvas)
    result.magFilter = result.minFilter = three.NearestFilter
    result.generateMipmaps = false
    result.flipY = false
    result.colorSpace = three.SRGBColorSpace
    return result
  }
  return { texture: wrap(color.canvas), emissive: light && (glow || tints) ? wrap(light.canvas) : null }
}

export function glowMaterial(three: typeof import('three'), map: Texture) {
  return new three.MeshBasicMaterial({ map, side: three.DoubleSide, transparent: true, alphaTest: .1, depthWrite: false, blending: three.CustomBlending, blendEquation: three.MaxEquation })
}

/** Puts a cosmetic on a skinview3d player, hung on the parts the game hangs it on. */
export async function wearCosmetic(selection: CosmeticSelection, skin: SkinParts, outline = false): Promise<WornCosmetic> {
  if (typeof selection !== 'string' && selection.slot === 'cloak') return { update() {}, play() { return false }, remove() {} }
  const three = await import('three')
  const loaded = await load(selection)
  const { idle, clips, texture, emissive, particles } = loaded
  const item = typeof selection === 'string' ? COSMETICS.find(entry => entry.id === selection)! : selection
  const options = resolveDecorationSettings(item, typeof selection === 'string' ? undefined : selection.settings)
  // Hung on the other side: reflected as a whole, an arm decoration moved to the other arm.
  const flipped = options.mirrored && loaded.geometry ? mirrorGeometry(loaded.geometry) : null
  const bones = flipped ? parseGeometry(flipped, 0, true) : loaded.bones
  const hulls = flipped ? parseGeometry(flipped, OUTLINE_WIDTH, true) : loaded.hulls
  const shift = (layer: string) => {
    const channel = options.caps.colors.find(entry => entry.layer === layer)
    return channel ? colorShift(channel.default, options.colors[channel.id]!) : null
  }
  const effect = particles ? await wearParticlePreview(particles, skin, shift('particles')) : null
  const channels = options.caps.colors.filter(entry => entry.layer === 'tint')
  const painted = await recolor(texture, emissive, shift('base'), shift('glow'), channels.length ? { bones, colors: channels.map(entry => options.colors[entry.id]!) } : null)
  const hidden = new Set(options.variant?.hide ?? [])

  const translucent = (loaded.geometry as any)?.['minecraft:geometry']?.[0]?.description?.spectra_translucent === true
  const solid = new three.MeshBasicMaterial({ map: painted?.texture ?? texture, side: three.DoubleSide, alphaTest: translucent ? .001 : .1, transparent: translucent, depthWrite: !translucent })
  const ink = new three.MeshBasicMaterial({ color: options.colors.outline ?? 0x080a0c, side: three.BackSide })
  const glow = emissive && options.variant?.glow !== false && glowMaterial(three, painted?.emissive ?? emissive)
  const geometries: { dispose: () => void }[] = []
  const roots: Group[] = []
  const groups = new Map<string, { outer: Group, inner: Group, bone: BedrockBone }>()
  const follower = item.slot === 'pet' && skin.parent ? createPetFollower(skin.parent, bones.find(bone => !bone.parent)!.pivot) : null

  const mesh = (source: BedrockBone) => {
    const geometry = new three.BufferGeometry()
    geometry.setAttribute('position', new three.Float32BufferAttribute(source.positions, 3))
    geometry.setAttribute('uv', new three.Float32BufferAttribute(source.uvs, 2))
    geometry.setAttribute('normal', new three.Float32BufferAttribute(source.normals, 3))
    const faces = source.positions.length / 12
    geometry.setIndex(Array.from({ length: faces }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)).flat())
    geometries.push(geometry)
    return geometry
  }
  const inked = options.outline || (outline && options.caps.outline)

  bones.forEach((bone, index) => {
    const pivot = bone.part ? PART_PIVOT[bone.part] : bone.pivot
    const outer = new three.Group()
    const inner = new three.Group()
    outer.rotation.order = 'ZYX'
    inner.position.set(-pivot[0], -pivot[1], -pivot[2])
    outer.add(inner)
    // Whole cubes grown on every side, drawn from the inside, so the outline's edges meet at the corners.
    if (inked && hulls[index]?.positions.length) inner.add(new three.Mesh(mesh(hulls[index]!), ink))
    if (bone.positions.length) {
      const geometry = mesh(bone)
      inner.add(new three.Mesh(geometry, solid))
      if (glow) inner.add(new three.Mesh(geometry, glow))
    }
    groups.set(bone.name, { outer, inner, bone })
  })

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
    root.position.y += options.height
    root.add(outer)
    roots.push(root)
    const part = follower?.anchor ?? (bone.part && bone.part !== 'root' ? skin[bone.part] : skin)
    part.add(root)
  }

  let playing: { clip: BedrockAnimation, start: number } | null = null
  function update(seconds: number) {
    effect?.update(seconds)
    follower?.update(seconds)
    const locomotion = follower && follower.state.speed > .5 ? clips.get('walk') : null
    if (playing && (seconds < playing.start || seconds - playing.start >= playing.clip.length)) playing = null
    for (const { outer, bone } of groups.values()) {
      const at = bone.part ? [0, 0, 0] : bone.pivot
      const rest = bone.part ? [0, 0, 0] : bone.rotation
      const p = (playing && poseBone(playing.clip, bone.name, seconds - playing.start)) || (locomotion && poseBone(locomotion, bone.name, follower!.state.distance / 8)) || (idle && poseBone(idle, bone.name, seconds))
      // The rest pose is reflected already; its animation moves reflect too.
      const flip = flipped ? -1 : 1
      outer.position.set(at[0]! + flip * (p?.position[0] ?? 0), at[1]! - (p?.position[1] ?? 0), at[2]! + (p?.position[2] ?? 0))
      outer.rotation.set(rest[0]! + (p?.rotation[0] ?? 0), rest[1]! + flip * (p?.rotation[1] ?? 0), rest[2]! + flip * (p?.rotation[2] ?? 0))
      const scale = p?.scale ?? [1, 1, 1]
      outer.visible = !hidden.has(bone.name) && scale.some(s => s !== 0)
      outer.scale.set(scale[0]!, scale[1]!, scale[2]!)
    }
    follower?.ground()
  }
  update(0)

  const visibility = holdPlayerVisibility(skin, loaded.geometry)
  return {
    objects: follower ? [follower.group] : [],
    update(seconds) { visibility.update(); update(seconds) },
    play(name, seconds) {
      const clip = clips.get(name)
      if (!clip) return false
      playing = { clip, start: seconds }
      return true
    },
    remove() {
      visibility.remove()
      effect?.remove()
      follower?.remove()
      for (const root of roots) root.removeFromParent()
      for (const geometry of geometries) geometry.dispose()
      solid.dispose()
      ink.dispose()
      if (glow) glow.dispose()
      painted?.texture.dispose()
      painted?.emissive?.dispose()
    },
  }
}
