import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { projectFromExport } from './blockbench-project.mjs'

const ID = 'breeze_aura'
export const BREEZE_FRAMES = 15
export const BREEZE_ATLAS = [512, 256]
export const BREEZE_REFERENCE = [384, 192, 64, 64]
const duration = 3
const channels = [{ label: 'Wind', default: '#e6f4ff' }, { label: 'Gusts', default: '#adc4d6' }]
export const breezeEntry = {
  id: ID, title: 'Breeze aura', summary: 'Counter-rotating currents of wind inspired by the Breeze. Customize the wind and gust colors.',
  category: 'aura', websiteSlot: 'aura', attachment: 'root', cubes: 150, bones: 64,
  animationLength: duration, variants: [], channels, allowOutline: false, tags: ['new'], textureSize: BREEZE_ATLAS,
}

// Some source exports contain the same JSON document twice. Accept identical
// copies, but never silently discard a different animation or trailing garbage.
export function readBreezeAnimation(text) {
  const documents = []
  let start = -1, depth = 0, quoted = false, escaped = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (start < 0) {
      if (/\s/.test(c)) continue
      if (c !== '{') throw new Error('Expected a Breeze animation JSON object')
      start = i
    }
    if (quoted) {
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) {
      documents.push(JSON.parse(text.slice(start, i + 1)))
      start = -1
    }
  }
  if (start >= 0 || !documents.length || documents.some(doc => JSON.stringify(doc) !== JSON.stringify(documents[0]))) throw new Error('Incomplete or conflicting Breeze animations')
  return documents[0]
}

const raised = vector => [vector[0], vector[1] + 24, vector[2]]
const boxUv = ([u, v], [w, h, d]) => ({
  north: { uv: [u + d, v + d], uv_size: [w, h] }, east: { uv: [u, v + d], uv_size: [d, h] },
  south: { uv: [u + d * 2 + w, v + d], uv_size: [w, h] }, west: { uv: [u + d + w, v + d], uv_size: [d, h] },
  up: { uv: [u + d, v], uv_size: [w, d] }, down: { uv: [u + d + w, v + d], uv_size: [w, -d] },
})

export function breezeGeometry(source, flipbook = true) {
  const original = source['minecraft:geometry'][0]
  if (original.description.texture_width !== 128 || original.description.texture_height !== 64 || original.bones.length !== 7) throw new Error('Unexpected Breeze source geometry')
  const sourceNames = new Set(original.bones.map(bone => bone.name))
  for (const name of ['glow_aura', 'clockwise', 'counterclockwise', 'color_0_clockwise', 'color_1_clockwise', 'color_0_counterclockwise', 'color_1_counterclockwise']) if (!sourceNames.has(name)) throw new Error('Missing Breeze bone: ' + name)
  const bones = [{ name: 'root', pivot: [0, 24, 0] }]
  for (const bone of original.bones) {
    const colored = bone.name.startsWith('color_')
    for (let frame = 0; frame < (colored && flipbook ? BREEZE_FRAMES : 1); frame++) {
      const offset = [frame % 4 * 128, Math.floor(frame / 4) * 64]
      const copy = { ...structuredClone(bone), name: bone.name === 'glow_aura' ? ID : bone.name + (colored && flipbook ? `_frame_${String(frame).padStart(2, '0')}` : ''), parent: bone.parent === 'glow_aura' ? ID : bone.parent ?? 'root', pivot: raised(bone.pivot) }
      if (bone.cubes) copy.cubes = bone.cubes.map((cube, index) => ({
        ...structuredClone(cube), name: `${copy.name}_${index + 1}`, origin: raised(cube.origin), ...(cube.pivot ? { pivot: raised(cube.pivot) } : {}),
        uv: Object.fromEntries(Object.entries(boxUv(cube.uv, cube.size)).map(([side, face]) => [side, { ...face, uv: [face.uv[0] + offset[0], face.uv[1] + offset[1]] }])),
      }))
      bones.push(copy)
    }
  }
  return { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: `geometry.spectra.${ID}`, texture_width: 512, texture_height: 256, visible_bounds_width: 4, visible_bounds_height: 4, visible_bounds_offset: [0, 1, 0], spectra_unlit: true }, bones }] }
}

export function breezeAnimation(source, geometry, flipbook = true) {
  const original = Object.values(source.animations)[0]
  if (original.animation_length !== duration || !original.bones.clockwise || !original.bones.counterclockwise || !original.bones.glow_aura) throw new Error('Unexpected Breeze source animation')
  const tracks = { clockwise: structuredClone(original.bones.clockwise), counterclockwise: structuredClone(original.bones.counterclockwise), [ID]: structuredClone(original.bones.glow_aura) }
  if (flipbook) for (const bone of geometry['minecraft:geometry'][0].bones) {
    if (!bone.name.startsWith('color_')) continue
    const frame = Number(bone.name.slice(-2)), on = [1, 1, 1], off = [0, 0, 0]
    const scale = { 0: frame === 0 ? on : off }
    // At every boundary pre/post changes the frame instantly. Plain keys would
    // interpolate the scale, causing overlapping frames and flickering boxes.
    for (let cycle = 0; cycle < duration; cycle++) {
      const start = cycle + frame / BREEZE_FRAMES, end = cycle + (frame + 1) / BREEZE_FRAMES
      if (start > 0) scale[start] = { pre: off, post: on }
      scale[end] = { pre: on, post: off }
    }
    scale[duration] = frame === 0 ? { pre: off, post: on } : { pre: frame === BREEZE_FRAMES - 1 ? on : off, post: off }
    tracks[bone.name] = { scale }
  }
  return { format_version: '1.8.0', animations: { [`animation.spectra.${ID}.idle`]: { loop: true, animation_length: duration, bones: tracks } } }
}

export async function writeBreezeExample(root) {
  const saved = resolve(root, 'creator-examples/source-overrides', ID), input = resolve(saved, 'source')
  const output = resolve(root, 'creator-examples/blockbench', ID), exported = resolve(output, 'export')
  const source = JSON.parse(await readFile(resolve(input, 'geo.json'), 'utf8'))
  const animation = readBreezeAnimation(await readFile(resolve(input, 'animation.txt'), 'utf8'))
  const { data: wind, info } = await sharp(resolve(input, 'wind.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  if (info.width !== 128 || info.height !== 8192) throw new Error('Expected 128 Breeze frames of 128 × 64')
  const atlas = Buffer.alloc(512 * 256 * 4)
  for (let frame = 0; frame < BREEZE_FRAMES; frame++) {
    const sourceFrame = Math.floor(frame * 128 / BREEZE_FRAMES), x = frame % 4 * 128, y = Math.floor(frame / 4) * 64
    for (let row = 0; row < 64; row++) wind.copy(atlas, ((y + row) * 512 + x) * 4, ((sourceFrame * 64 + row) * 128) * 4, ((sourceFrame * 64 + row + 1) * 128) * 4)
  }
  const skin = await sharp(resolve(root, 'public/skins/makotopd-c99628852983.png')).ensureAlpha().raw().toBuffer()
  for (let y = 0; y < 64; y++) skin.copy(atlas, ((192 + y) * 512 + 384) * 4, y * 64 * 4, (y + 1) * 64 * 4)
  const texture = await sharp(atlas, { raw: { width: 512, height: 256, channels: 4 } }).png().toBuffer()
  const emissive = await sharp({ create: { width: 512, height: 256, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()
  const geometry = breezeGeometry(source), animations = breezeAnimation(animation, geometry)
  const previous = JSON.parse(await readFile(resolve(root, 'creator-examples/blockbench/candle_aura/candle_aura.bbmodel'), 'utf8'))
  function project(geo, anim) {
    const result = projectFromExport('Breeze aura', geo, anim, texture, previous)
    Object.assign(result, { name: 'Breeze aura', model_identifier: 'spectra.breeze_aura', visible_box: [4, 4, 1] })
    result.textures[0].name = 'texture.png'
    for (const cube of result.elements.filter(cube => cube.export === false)) for (const face of Object.values(cube.faces)) {
      face.uv = face.uv.map((value, i) => value + (i % 2 ? 192 : 384 - 64))
    }
    return result
  }
  await mkdir(exported, { recursive: true })
  const json = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n')
  for (const [name, value] of [['geometry.json', geometry], ['animations.json', animations], ['channels.json', channels]]) {
    await json(resolve(saved, name), value); await json(resolve(exported, name), value)
  }
  for (const [name, value] of [['texture.png', texture], ['emissive.png', emissive]]) {
    await writeFile(resolve(saved, name), value); await writeFile(resolve(exported, name), value)
  }
  await json(resolve(output, ID + '.bbmodel'), project(geometry, animations))
  const authoring = breezeGeometry(source, false)
  await json(resolve(output, ID + '-authoring.bbmodel'), project(authoring, breezeAnimation(animation, authoring, false)))
  const files = { 'geometry.json': geometry, 'animations.json': animations, 'channels.json': channels, 'texture.png': texture.toString('base64'), 'emissive.png': emissive.toString('base64') }
  await json(resolve(output, ID + '.spectra-cosmetic'), { format: 1, slot: 'aura', allowOutline: false, files })
  return structuredClone(breezeEntry)
}
