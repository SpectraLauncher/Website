import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { renderSkin, type RenderFace, type SkinRenderResult, type Texture } from '../../utils/mc/skinRender'
import { cameraFor, poseById, posedParts, type Pose, type PoseVec } from '../../utils/mc/skinPose'
import { authoredSide, bakeTints, channelMap, parseAnimation, parseGeometry, PART_PIVOT, poseBone, type BedrockBone } from './bedrock'
import { parseDecorationChannels, parseDecorationVariants } from '../../../shared/utils/decoration-options'
import { compileMolang, type MolangContext } from './molang'
import type { SkinModel } from '../../utils/mc/skin'
import { sphereParticleSpawn } from './particleSpawn'
import { capeAttachment, torsoJoints } from '../../utils/mc/skinExtras'
import { previewCapeTexture } from './cape'
import { decorationHiddenParts } from '../../../shared/utils/decoration-visibility'

export interface CatalogRenderSource {
  slot: string
  files: Record<string, any>
  textures: Record<string, Texture>
  model?: SkinModel
  /** Channel colors in channel order; channels.json defaults fill the rest. */
  tints?: (string | undefined)[]
  height?: number
  variant?: string
  time?: number
}

export function catalogPose(slot: string, alternate = false): Pose {
  const pose = poseById(slot === 'particles' || slot === 'pet' ? 'walking' : 'default')!
  return {
    ...pose,
    parts: { ...pose.parts, ...(slot === 'companion' ? { head: [-5, -8, -4], rightArm: [-12, 0, -12], leftArm: [8, 0, 10] } : slot === 'head' ? { rightArm: [-8, 0, 8], leftArm: [6, 0, -8], rightLeg: [8, 0, 0], leftLeg: [-8, 0, 0] } : {}) },
    camera: { ...pose.camera, yaw: slot === 'back' || slot === 'tail' || slot === 'cape' || slot === 'cloak' ? (alternate ? 148 : 210) : (alternate ? -28 : 28), pitch: 10, zoom: 1 },
  }
}

export function decorationRenderFaces(source: CatalogRenderSource, pose: Pose): RenderFace[] {
  if (source.slot === 'cloak') return []
  if (source.slot === 'particles') return particleFaces(source, pose)
  const bones = parseGeometry(source.files['geometry.json'])
  const styles = source.files['variants.json'] ? parseDecorationVariants(source.files['variants.json']) : []
  const hidden = new Set((styles.find(style => style.id === source.variant) ?? styles[0])?.hide ?? [])
  const byName = new Map(bones.map(bone => [bone.name, bone]))
  const isHidden = (bone: BedrockBone): boolean => hidden.has(bone.name) || Boolean(bone.parent && byName.has(bone.parent) && isHidden(byName.get(bone.parent)!))
  const idle = source.files['animations.json'] ? parseAnimation(source.files['animations.json'], 'idle') : null
  const groups = new Map<string, { matrix: Matrix4, bone: BedrockBone }>()
  const channels = source.files['channels.json'] ? parseDecorationChannels(source.files['channels.json']) : null
  const tinted = (picture: Texture | undefined) => {
    if (!picture || !channels) return picture
    const data = new Uint8ClampedArray(picture.data)
    bakeTints(data, channelMap(bones, picture.width, picture.height).map, channels.map((channel, i) => source.tints?.[i] ?? channel.default))
    return { ...picture, data }
  }
  const texture = tinted(source.textures['texture.png'])!
  const emissive = tinted(source.textures['emissive.png'])
  const parts = posedParts(pose, source.model ?? 'classic', false)
  for (const bone of bones) {
    const pivot = bone.part ? PART_PIVOT[bone.part] : bone.pivot
    const at = bone.part ? pivot : bone.pivot
    const rest = bone.part ? [0, 0, 0] : bone.rotation
    const animated = idle && poseBone(idle, bone.name, source.time ?? 1.15)
    const matrix = new Matrix4().compose(
      new Vector3(at[0]! + (animated?.position[0] ?? 0), at[1]! - (animated?.position[1] ?? 0), at[2]! + (animated?.position[2] ?? 0)),
      new Quaternion().setFromEuler(new Euler(rest[0]! + (animated?.rotation[0] ?? 0), rest[1]! + (animated?.rotation[1] ?? 0), rest[2]! + (animated?.rotation[2] ?? 0), 'ZYX')),
      new Vector3(...(animated?.scale ?? [1, 1, 1])),
    ).multiply(new Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]))
    groups.set(bone.name, { matrix, bone })
  }
  const transform = (bone: BedrockBone): Matrix4 => {
    const group = groups.get(bone.name)!
    const parent = bone.parent && !bone.part ? groups.get(bone.parent) : undefined
    return parent ? transform(parent.bone).multiply(group.matrix) : group.matrix.clone()
  }
  const attachment = (bone: BedrockBone): BedrockBone['part'] => bone.part || (bone.parent && groups.has(bone.parent) ? attachment(groups.get(bone.parent)!.bone) : null)
  const faces: RenderFace[] = []
  for (const bone of bones) {
    const matrix = transform(bone)
    if (isHidden(bone)) continue
    const part = attachment(bone)
    const joints = part === 'cape' ? capeAttachment(pose, 1, torsoJoints(pose)).joints : part && part !== 'root' ? parts.find(item => item.id === part)?.joints : undefined
    for (let offset = 0; offset < bone.positions.length; offset += 12) {
      const corners: PoseVec[] = [], uvs: Array<[number, number]> = []
      for (const index of [1, 0, 2, 3]) {
        const point = new Vector3().fromArray(bone.positions, offset + index * 3).applyMatrix4(matrix)
        corners.push([point.x, 24 - point.y + (source.height ?? 0), -point.z])
        const uv = offset / 3 * 2 + index * 2
        uvs.push([bone.uvs[uv]! * texture.width, bone.uvs[uv + 1]! * texture.height])
      }
      faces.push({ corners, uvs, texture, emissive, joints, unlit: source.files['geometry.json']['minecraft:geometry'][0].description.spectra_unlit === true })
    }
  }
  if (source.slot === 'pet' && faces.length) {
    const floor = Math.min(...faces.flatMap(face => face.corners.map(point => point[1])))
    for (const face of faces) for (const point of face.corners) point[1] -= floor
  }
  return faces
}

function particleFaces(source: CatalogRenderSource, pose: Pose): RenderFace[] {
  const components = source.files['particle.json'].particle_effect.components
  const sphere = components['minecraft:emitter_shape_sphere']
  const local = components['minecraft:emitter_local_space']?.position === true
  const rate = Math.min(64, components['minecraft:emitter_rate_steady'].spawn_rate)
  const count = Math.min(128, components['minecraft:emitter_rate_steady'].max_particles)
  const expression = (value: string | number) => typeof value === 'number' ? () => value : compileMolang(value)
  const lifetime = expression(components['minecraft:particle_lifetime_expression'].max_lifetime)
  const sizes = components['minecraft:particle_appearance_billboard'].size.map(expression)
  const colors = components['minecraft:particle_appearance_tinting'].color.map(expression)
  const rotation = expression(components['minecraft:particle_initial_spin'].rotation)
  const rotationRate = expression(components['minecraft:particle_initial_spin'].rotation_rate)
  const tex = source.textures['particle.png']!
  const camera = cameraFor(pose)
  const yaw = camera.yaw * Math.PI / 180, pitch = camera.pitch * Math.PI / 180
  const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
  const up = new Vector3(Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch))
  const random = (seed: number) => { const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n) }
  const faces: RenderFace[] = []
  const time = source.time ?? 2.4, latest = Math.floor(time * rate)
  for (let birth = Math.max(0, latest - count + 1); birth <= latest; birth++) {
    const age = time - birth / rate
    const variables: Record<string, number> = { particle_age: age, particle_lifetime: 1, ...Object.fromEntries([1, 2, 3, 4].map(n => [`particle_random_${n}`, random(birth * 7 + n)])) }
    const context: MolangContext = { animTime: time, lifeTime: time, distanceMoved: 0, moveSpeed: 0, variables }
    variables.particle_lifetime = Math.min(10, Math.max(0.05, lifetime(context)))
    if (age >= variables.particle_lifetime) continue
    const spawn = sphereParticleSpawn(sphere, [random(birth * 7 + 5), random(birth * 7 + 6), random(birth * 7 + 7)])
    const center = new Vector3(...spawn.position).multiplyScalar(16)
    center.addScaledVector(new Vector3(...spawn.direction), components['minecraft:particle_initial_speed'] * age * 16)
    center.addScaledVector(new Vector3(...components['minecraft:particle_motion_dynamic'].linear_acceleration as PoseVec), age * age * 8)
    if (!local) center.x -= age * 12
    const spin = (rotation(context) + rotationRate(context) * age) * Math.PI / 180
    const r = right.clone().multiplyScalar(Math.cos(spin)).addScaledVector(up, Math.sin(spin)).multiplyScalar(sizes[0](context) * 16)
    const u = up.clone().multiplyScalar(Math.cos(spin)).addScaledVector(right, -Math.sin(spin)).multiplyScalar(sizes[1](context) * 16)
    const texture: Texture = { ...tex, data: new Uint8ClampedArray(tex.data) }
    const rgba = colors.map((color: (context: MolangContext) => number) => Math.min(1, Math.max(0, color(context))))
    for (let pixel = 0; pixel < texture.data.length; pixel++) texture.data[pixel] = texture.data[pixel]! * rgba[pixel % 4]!
    faces.push({ corners: [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => center.clone().addScaledVector(r, x!).addScaledVector(u, y!).toArray() as PoseVec), uvs: [[0, 0], [tex.width, 0], [0, tex.height], [tex.width, tex.height]], texture, unlit: true, castsShadow: false })
  }
  return faces
}

export function renderCatalogDecoration(skin: Texture, source: CatalogRenderSource, size = 512, alternate = false): SkinRenderResult {
  const pose = catalogPose(source.slot, alternate)
  return renderSkin({ skin, pose, crop: 'full', model: source.model ?? 'classic', size, light: 'studio', groundShadow: true, shadowLength: 0.18, margin: 0.84, hiddenParts: decorationHiddenParts(source.files['geometry.json']), cape: source.slot === 'cloak' ? source.textures['texture.png'] : source.slot === 'cape' ? previewCapeTexture() : null, faces: decorationRenderFaces(source, pose) })
}

const BACK_SLOTS = ['back', 'tail', 'cape', 'cloak']

/**
 * Every decoration of a set worn at once. One per slot (and side), first in the
 * set's order wins; the camera faces whichever side most of them are on.
 */
export function renderCatalogOutfit(skin: Texture, sources: CatalogRenderSource[], size = 512, alternate = false): SkinRenderResult {
  const seen = new Set<string>()
  const worn = sources.filter(source => {
    const key = `${source.slot}:${source.slot === 'companion' || source.slot === 'arms' ? authoredSide(source.files['geometry.json']) ?? '' : ''}`
    return !seen.has(key) && seen.add(key)
  })
  const slots = worn.map(source => source.slot)
  const back = slots.filter(slot => BACK_SLOTS.includes(slot)).length > slots.filter(slot => !BACK_SLOTS.includes(slot) && slot !== 'particles' && slot !== 'aura').length
  const lead = ['pet', 'particles', 'companion', 'head'].find(slot => slots.includes(slot)) ?? 'default'
  const pose = catalogPose(lead, alternate)
  pose.camera.yaw = back !== alternate ? 210 : 28
  const cloak = worn.find(source => source.slot === 'cloak')
  return renderSkin({
    skin, pose, crop: 'full', model: worn[0]?.model ?? 'classic', size, light: 'studio', groundShadow: true, shadowLength: 0.18, margin: 0.84,
    hiddenParts: [...new Set(worn.flatMap(source => decorationHiddenParts(source.files['geometry.json'])))],
    cape: cloak ? cloak.textures['texture.png'] : slots.includes('cape') ? previewCapeTexture() : null,
    faces: worn.flatMap(source => decorationRenderFaces(source, pose)),
  })
}

export function trimCatalogRender(result: SkinRenderResult): SkinRenderResult {
  const { width, height, data } = result
  let left = width, top = height, right = 0, bottom = 0
  let subjectLeft = width, subjectTop = height, subjectRight = -1, subjectBottom = -1
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const alpha = data[(y * width + x) * 4 + 3]!
    if (alpha < 2) continue
    left = Math.min(left, x); right = Math.max(right, x)
    top = Math.min(top, y); bottom = Math.max(bottom, y)
    // The ground-shadow pass is capped at alpha 70; it must fit without moving the subject off centre.
    if (alpha > 70) {
      subjectLeft = Math.min(subjectLeft, x); subjectRight = Math.max(subjectRight, x)
      subjectTop = Math.min(subjectTop, y); subjectBottom = Math.max(subjectBottom, y)
    }
  }
  if (left > right) return result
  const cx = subjectRight >= 0 ? (subjectLeft + subjectRight) / 2 : (left + right) / 2
  const cy = subjectBottom >= 0 ? (subjectTop + subjectBottom) / 2 : (top + bottom) / 2
  const padding = Math.ceil(width * .025)
  const halfWidth = Math.max(cx - left, right - cx) + padding
  const halfHeight = Math.max(cy - top, bottom - cy) + padding
  left = Math.floor(cx - halfWidth); top = Math.floor(cy - halfHeight)
  right = Math.ceil(cx + halfWidth); bottom = Math.ceil(cy + halfHeight)
  const w = right - left + 1, h = bottom - top + 1
  const cropped = new Uint8ClampedArray(w * h * 4)
  const start = Math.max(0, left), end = Math.min(width - 1, right)
  for (let y = Math.max(0, top); y <= Math.min(height - 1, bottom); y++) {
    cropped.set(data.subarray((y * width + start) * 4, (y * width + end + 1) * 4), ((y - top) * w + start - left) * 4)
  }
  return { data: cropped, width: w, height: h }
}
