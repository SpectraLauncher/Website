import { createHash } from 'node:crypto'
import sharp, { type Metadata } from 'sharp'
import { DECORATION_SLOTS, type DecorationSlot } from '../../shared/utils/decorations'
import { isDecorationPlayerName, type DecorationPlayer } from '../../shared/utils/decoration-player'
import { parseDecorationChannels, parseDecorationVariants } from '../../shared/utils/decoration-options'
import { channelMap, parseGeometry } from '../../app/lib/decorations/bedrock'
import { validateCapeFiles } from './decoration-capes'
import { decorationHiddenParts } from '../../shared/utils/decoration-visibility'

export const DECORATION_FILES = ['geometry.json', 'animations.json', 'texture.png', 'emissive.png', 'channels.json', 'variants.json', 'particle.json', 'particle.png', 'cape.json'] as const
export const TEXTURE_SIZE = 512
export const TEXTURE_MAX_BYTES = 512 * 1024
export interface DecorationBundle { format: 1, slot: DecorationSlot, files: Record<string, unknown>, previewPlayer?: DecorationPlayer, allowOutline?: boolean }
function invalid(message: string): never { throw createError({ statusCode: 400, statusMessage: message }) }
const object = (value: unknown): value is Record<string, any> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const vector = (value: unknown, length = 3) => Array.isArray(value) && value.length === length && value.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 512)

function safeTree(value: unknown, depth = 0, budget = { nodes: 0 }) {
  if (++budget.nodes > 40_000 || depth > 24) invalid('The definition is too complex')
  if (typeof value === 'number' && (!Number.isFinite(value) || Math.abs(value) > 1_000_000)) invalid('A number is outside the supported range')
  if (typeof value === 'string' && (value.length > 512 || /https?:|javascript:|data:|[\\<>]/i.test(value))) invalid('The definition contains an unsupported expression or URL')
  if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) {
    if (['__proto__', 'constructor', 'prototype'].includes(key) || key.length > 128) invalid('The definition contains an invalid key')
    safeTree(child, depth + 1, budget)
  }
}

function validateGeometry(file: unknown) {
  if (!object(file)) invalid('Missing Bedrock geometry')
  const all = file['minecraft:geometry']
  if (!Array.isArray(all) || all.length !== 1 || !object(all[0])) invalid('Export one Bedrock geometry from Blockbench')
  const model = all[0]
  if (!object(model.description) || !Number.isInteger(model.description.texture_width) || !Number.isInteger(model.description.texture_height)
    || model.description.texture_width < 1 || model.description.texture_width > 512 || model.description.texture_height < 1 || model.description.texture_height > 512) invalid('Model texture dimensions must be between 1 and 512')
  if (!Array.isArray(model.bones) || !model.bones.length || model.bones.length > 64) invalid('A model may contain 1–64 bones')
  if (model.description.spectra_translucent !== undefined && typeof model.description.spectra_translucent !== 'boolean') invalid('Model translucency must be a boolean')
  const names = new Set<string>()
  let cubes = 0
  for (const bone of model.bones) {
    if (!object(bone) || typeof bone.name !== 'string' || !bone.name || names.has(bone.name)) invalid('Bone names must be unique')
    names.add(bone.name)
    if (bone.pivot !== undefined && !vector(bone.pivot)) invalid('Invalid bone pivot')
    if (bone.rotation !== undefined && !vector(bone.rotation)) invalid('Invalid bone rotation')
    if (bone.cubes !== undefined && !Array.isArray(bone.cubes)) invalid('Invalid cube list')
    for (const cube of bone.cubes || []) {
      if (++cubes > 512 || !object(cube) || !vector(cube.origin) || !vector(cube.size) || cube.size.some((n: number) => n < 0)) invalid('Invalid cube or cube limit exceeded')
      for (const field of ['pivot', 'rotation']) if (cube[field] !== undefined && !vector(cube[field])) invalid('Invalid cube transform')
      if (Array.isArray(cube.uv)) { if (!vector(cube.uv, 2)) invalid('Invalid cube UV') }
      else if (object(cube.uv)) for (const face of Object.values(cube.uv)) {
        if (!object(face) || !vector(face.uv, 2) || !vector(face.uv_size, 2)) invalid('Invalid face UV')
      }
      else invalid('Every cube needs UV coordinates')
    }
  }
  const parents = new Map<string, string>()
  for (const bone of model.bones) if (bone.parent) {
    if (!names.has(bone.parent)) invalid('A bone refers to a missing parent')
    parents.set(bone.name, bone.parent)
  }
  for (const name of names) { const visited = new Set<string>(); let at: string | undefined = name; while (at) { if (visited.has(at)) invalid('Bone parents contain a cycle'); visited.add(at); at = parents.get(at) } }
  safeTree(file)
  return model.description as { texture_width: number, texture_height: number }
}

function validateParticles(file: unknown) {
  if (!object(file) || !object(file.particle_effect) || !object(file.particle_effect.components)) invalid('Missing Bedrock particle effect')
  const c = file.particle_effect.components
  const rate = c['minecraft:emitter_rate_steady']
  const sphere = c['minecraft:emitter_shape_sphere']
  const billboard = c['minecraft:particle_appearance_billboard']
  if (!object(rate) || typeof rate.spawn_rate !== 'number' || rate.spawn_rate <= 0 || rate.spawn_rate > 64 || !Number.isInteger(rate.max_particles) || rate.max_particles < 1 || rate.max_particles > 128) invalid('Use a steady emitter with up to 64 particles/s and 128 live particles')
  if (!object(sphere) || typeof sphere.radius !== 'number' || sphere.radius < 0 || sphere.radius > 4 || !vector(sphere.offset) || (sphere.direction !== undefined && sphere.direction !== 'inwards' && sphere.direction !== 'outwards' && !vector(sphere.direction)) || (sphere.surface_only !== undefined && typeof sphere.surface_only !== 'boolean')) invalid('Use a sphere emitter within four blocks with a vector, inward or outward direction')
  if (!object(billboard) || !Array.isArray(billboard.size) || billboard.size.length !== 2) invalid('Use billboard particles with two size expressions')
  if (!object(c['minecraft:particle_lifetime_expression']) || c['minecraft:particle_lifetime_expression'].max_lifetime === undefined) invalid('Particle lifetime is required')
  if (!object(c['minecraft:particle_appearance_tinting']) || !Array.isArray(c['minecraft:particle_appearance_tinting'].color) || c['minecraft:particle_appearance_tinting'].color.length !== 4) invalid('Particle color needs four expressions')
  if (!object(c['minecraft:particle_initial_spin']) || !object(c['minecraft:particle_motion_dynamic']) || !vector(c['minecraft:particle_motion_dynamic'].linear_acceleration) || typeof c['minecraft:particle_initial_speed'] !== 'number') invalid('Particle spin, motion and initial speed are required')
  safeTree(file)
}

export async function validateDecorationBundle(input: unknown) {
  if (!object(input) || input.format !== 1 || !DECORATION_SLOTS.includes(input.slot) || !object(input.files)) invalid('Unsupported decoration bundle')
  const files = input.files
  if (Object.keys(files).some(name => !(DECORATION_FILES as readonly string[]).includes(name))) invalid('The bundle contains an unsupported file')
  const particle = input.slot === 'particles'
  const cloak = input.slot === 'cloak'
  if (cloak) await validateCapeFiles(files)
  else if (files['cape.json']) invalid('Only capes can contain cape designs')
  if (input.allowOutline !== undefined && typeof input.allowOutline !== 'boolean') invalid('Allow outline must be true or false')
  if (particle && (files['geometry.json'] || files['texture.png'] || files['emissive.png'])) invalid('Particle effects must not include model files')
  if (!particle && (files['particle.json'] || files['particle.png'])) invalid('Model decorations must not include particle files')
  const dimensions = cloak ? null : particle ? (validateParticles(files['particle.json']), null) : validateGeometry(files['geometry.json'])
  if (files['animations.json']) { if (!object(files['animations.json']) || !object(files['animations.json'].animations)) invalid('Invalid animation file'); safeTree(files['animations.json']) }
  if (particle && files['channels.json'] !== undefined) invalid('Particle effects have no color channels')
  if (particle && files['variants.json'] !== undefined) invalid('Particle effects have no model styles')
  if (dimensions) {
    try { decorationHiddenParts(files['geometry.json']) } catch { invalid('Invalid hidden player parts') }
    let channels = 0
    if (files['channels.json'] !== undefined) {
      try { channels = parseDecorationChannels(files['channels.json']).length }
      catch (error) { invalid((error as Error).message) }
      safeTree(files['channels.json'])
    }
    const bones = parseGeometry(files['geometry.json'])
    if (files['variants.json'] !== undefined) {
      try { parseDecorationVariants(files['variants.json'], new Set(bones.map(bone => bone.name))) }
      catch (error) { invalid((error as Error).message) }
      safeTree(files['variants.json'])
    }
    const highest = Math.max(-1, ...bones.map(bone => bone.channel ?? -1))
    if (highest >= channels) invalid(channels ? `color_${highest} has no entry in channels.json` : 'Add channels.json to name the color_<n> channels')
    // A tint is baked into the texels its faces use, so those texels must belong to that channel alone.
    if (channels && channelMap(bones, dimensions.texture_width, dimensions.texture_height).shared) invalid('A color channel shares texture pixels with another part; give each channel its own area of the texture')
  }
  for (const name of cloak ? [] : particle ? ['particle.png'] : ['texture.png', ...(files['emissive.png'] ? ['emissive.png'] : [])]) {
    const encoded = files[name]
    if (typeof encoded !== 'string' || encoded.length > 700_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) invalid(`${name} must be a PNG encoded as base64`)
    const bytes = Buffer.from(encoded, 'base64')
    if (bytes.length > TEXTURE_MAX_BYTES) invalid(`${name} exceeds 512 KB`)
    if (!bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) invalid(`${name} is not a PNG`)
    let meta: Metadata
    try { meta = await sharp(bytes, { limitInputPixels: 512 * 512 }).metadata(); await sharp(bytes, { limitInputPixels: 512 * 512 }).raw().toBuffer() }
    catch { invalid(`${name} could not be decoded`) }
    if (meta!.format !== 'png' || !meta!.width || !meta!.height || meta!.width > 512 || meta!.height > 512 || (meta!.pages || 1) !== 1) invalid('Textures may be single-frame PNGs up to 512 × 512')
    if (dimensions && (meta!.width !== dimensions.texture_width || meta!.height !== dimensions.texture_height)) invalid('Texture dimensions do not match the model')
  }
  let previewPlayer: DecorationPlayer | undefined
  if (input.previewPlayer !== undefined) {
    const player = input.previewPlayer
    if (!object(player) || typeof player.name !== 'string' || !isDecorationPlayerName(player.name) || typeof player.uuid !== 'string' || !/^[a-f0-9]{32}$/.test(player.uuid) || !['classic', 'slim'].includes(player.model) || typeof player.skin !== 'string' || player.skin.length > 700_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(player.skin)) invalid('Invalid catalog player snapshot')
    try {
      const skin = sharp(Buffer.from(player.skin, 'base64'), { limitInputPixels: 64 * 64 })
      const meta = await skin.metadata()
      if (meta.format !== 'png' || meta.width !== 64 || ![32, 64].includes(meta.height!) || (meta.pages || 1) !== 1) invalid('Catalog skins must be 64 × 64 or 64 × 32 PNGs')
      await skin.raw().toBuffer()
    } catch { invalid('The catalog player skin could not be decoded') }
    previewPlayer = { name: player.name, uuid: player.uuid, model: player.model, skin: player.skin }
  }
  const cubes = particle || cloak ? [] : files['geometry.json']['minecraft:geometry'][0].bones.filter((bone: any) => !bone.name.startsWith('ref_')).flatMap((bone: any) => bone.cubes || [])
  const flat = !particle && cubes.length > 0 && cubes.every((cube: any) => cube.size.some((size: number) => size === 0))
  const outline = particle || cloak || flat ? false : input.allowOutline
  const bundle: DecorationBundle = { format: 1, slot: input.slot, files: Object.fromEntries(Object.keys(files).sort().map(key => [key, files[key]])), ...(previewPlayer ? { previewPlayer } : {}), ...(outline === undefined ? {} : { allowOutline: outline }) }
  const content = Buffer.from(JSON.stringify(bundle))
  if (content.length > (cloak ? 8_000_000 : 2_000_000)) invalid('The decoration bundle exceeds its size limit')
  return { bundle, content, sha1: createHash('sha1').update(content).digest('hex'), sha512: createHash('sha512').update(content).digest('hex') }
}
