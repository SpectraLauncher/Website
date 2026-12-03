import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'

const folder = process.argv[2]
if (!folder) throw new Error('Pass the folder containing geo.json, animation.json and one PNG texture')
const source = JSON.parse(await readFile(resolve(folder, 'geo.json'), 'utf8'))['minecraft:geometry'][0]
const animations = JSON.parse(await readFile(resolve(folder, 'animation.json'), 'utf8'))
const pictures = (await readdir(folder)).filter(name => name.endsWith('.png'))
if (pictures.length !== 1) throw new Error('The reference needs one texture')
const { data, info } = await sharp(resolve(folder, pictures[0])).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const density = info.width / 64
if (info.width !== info.height || !Number.isInteger(density)) throw new Error('Expected a square texture matching the 64px logical atlas')
const end = source.bones.findIndex((bone, index) => index > 0 && !bone.parent)
const original = structuredClone(source.bones.slice(0, end < 0 ? undefined : end))
const idle = animations.animations.idle
const byName = new Map(original.map(bone => [bone.name, bone]))
for (const bone of original) for (const [index, cube] of (bone.cubes ?? []).entries()) {
  cube.name = bone.name + '_' + index
  cube.channel = bone.name.startsWith('bauble_') ? (index ? 3 : 1)
    : bone.name.startsWith('branch_') ? [3, 2, 0][index]
      : bone.name.startsWith('needles_') ? 0
        : /^(glow_lights_|bow_loop_)/.test(bone.name) ? 1 : 3
  cube.glow = bone.name.startsWith('glow_lights_')
}
// These baubles have no local motion: merging them retains their parent's transform and saves bones for tint layers.
for (const bone of original.filter(bone => bone.name.startsWith('bauble_'))) {
  if (idle.bones[bone.name] || bone.rotation?.some(Boolean)) throw new Error('Cannot flatten an animated ornament')
  byName.get(bone.parent).cubes.push(...bone.cubes)
}
const selected = original.filter(bone => !/^(bauble_|deco_back_)/.test(bone.name))
const rootName = selected[0].name
const rename = name => name === rootName ? 'fir_mount' : name.startsWith('branch_') ? name
  : name.startsWith('needles_') ? 'color_0_' + name
    : /^(glow_lights_|bow_loop_)/.test(name) ? 'color_1_' + name
      : /^(deco_front_|bell_(left|right)_)/.test(name) ? 'color_3_' + name : name
const shift = point => [point[0], point[1] + 23, point[2]]
const boxUv = ([u, v], size) => {
  const [w, h, d] = size.map(Math.floor)
  return { north: { uv: [u + d, v + d], uv_size: [w, h] }, east: { uv: [u, v + d], uv_size: [d, h] }, south: { uv: [u + d * 2 + w, v + d], uv_size: [w, h] }, west: { uv: [u + d + w, v + d], uv_size: [d, h] }, up: { uv: [u + d, v], uv_size: [w, d] }, down: { uv: [u + d + w, v + d], uv_size: [w, -d] } }
}
const regions = new Map()
const bones = [{ name: 'body', pivot: [0, 24, 0], cubes: [] }]
for (const sourceBone of selected) {
  const bone = { ...sourceBone, name: rename(sourceBone.name), parent: sourceBone.parent ? rename(sourceBone.parent) : 'body', pivot: shift(sourceBone.pivot ?? [0, 0, 0]), cubes: [] }
  bones.push(bone)
  const layers = new Map()
  for (const sourceCube of sourceBone.cubes ?? []) {
    const { channel, glow, ...cube } = sourceCube
    cube.origin = shift(cube.origin)
    if (cube.pivot) cube.pivot = shift(cube.pivot)
    cube.uv = boxUv(cube.uv, cube.size)
    if (cube.size[2] === 0) delete cube.uv.north
    if (cube.size[1] === 0) delete cube.uv.down
    if (cube.size[0] === 0) delete cube.uv.east
    for (const [face, uv] of Object.entries(cube.uv)) {
      if (!uv.uv_size[0] || !uv.uv_size[1]) { delete cube.uv[face]; continue }
      const x = Math.floor(Math.min(uv.uv[0], uv.uv[0] + uv.uv_size[0])), y = Math.floor(Math.min(uv.uv[1], uv.uv[1] + uv.uv_size[1]))
      const w = Math.ceil(Math.max(uv.uv[0], uv.uv[0] + uv.uv_size[0])) - x, h = Math.ceil(Math.max(uv.uv[1], uv.uv[1] + uv.uv_size[1])) - y
      const key = [channel, glow, x, y, w, h].join(':')
      if (!regions.has(key)) regions.set(key, { channel, glow, x, y, w, h, scale: channel === 0 ? density : 1, faces: [] })
      regions.get(key).faces.push(uv)
    }
    if (bone.name.startsWith('branch_')) {
      if (!layers.has(channel)) {
        const layer = { name: `color_${channel}_${bone.name}`, parent: bone.name, pivot: [...bone.pivot], cubes: [] }
        layers.set(channel, layer); bones.push(layer)
      }
      layers.get(channel).cubes.push(cube)
    } else bone.cubes.push(cube)
  }
}
if (bones.length > 64) throw new Error('Too many bones after separating color layers')
const bins = [{ x: 0, y: 0, width: 64, height: 128, rows: [] }, { x: 64, y: 64, width: 64, height: 64, rows: [] }]
const atlas = Buffer.alloc(128 * 128 * 4), light = Buffer.alloc(atlas.length)
for (const region of [...regions.values()].sort((a, b) => b.h * b.scale - a.h * a.scale || b.w * b.scale - a.w * a.scale)) {
  const width = region.w * region.scale, height = region.h * region.scale
  let at
  for (const bin of bins) {
    let row = bin.rows.find(row => row.h >= height && row.x + width <= bin.width)
    const nextY = bin.rows.reduce((height, row) => height + row.h, 0)
    if (!row && nextY + height <= bin.height && width <= bin.width) { row = { x: 0, y: nextY, h: height }; bin.rows.push(row) }
    if (!row) continue
    at = [bin.x + row.x, bin.y + row.y]; row.x += width; break
  }
  if (!at) throw new Error('Reference UVs do not fit the isolated atlas')
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sx = Math.floor((region.x + x / region.scale) * density), sy = Math.floor((region.y + y / region.scale) * density)
    if (sx < 0 || sx >= info.width || sy < 0 || sy >= info.height) throw new Error('Reference UV is outside the texture: ' + JSON.stringify(region))
    const src = (sy * info.width + sx) * 4, dst = ((at[1] + y) * 128 + at[0] + x) * 4
    const shade = Math.max(data[src], data[src + 1], data[src + 2])
    const pixel = [shade, shade, shade, data[src + 3]]
    atlas.set(pixel, dst)
    if (region.glow) light.set(pixel, dst)
  }
  for (const uv of region.faces) {
    uv.uv = [at[0] + (uv.uv[0] - region.x) * region.scale, at[1] + (uv.uv[1] - region.y) * region.scale]
    uv.uv_size = uv.uv_size.map(value => value * region.scale)
  }
}
const skin = await sharp('public/skins/makotopd-c99628852983.png').ensureAlpha().raw().toBuffer()
for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) atlas.set(skin.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4), (y * 128 + x + 64) * 4)
const names = new Set(bones.map(bone => bone.name))
const tracks = Object.fromEntries(Object.entries(idle.bones).filter(([name]) => names.has(rename(name))).map(([name, value]) => [rename(name), value]))
const output = resolve('creator-examples/source-overrides/christmas_wings')
await mkdir(output, { recursive: true })
const json = (name, value) => writeFile(resolve(output, name), JSON.stringify(value, null, 2) + '\n')
await json('geometry.json', { format_version: '1.12.0', 'minecraft:geometry': [{ description: { ...source.description, identifier: 'geometry.spectra.christmas_wings', texture_width: 128, texture_height: 128 }, bones }] })
await json('animations.json', { format_version: '1.8.0', animations: { 'animation.spectra.christmas_wings.idle': { loop: true, animation_length: idle.animation_length, bones: tracks } } })
await sharp(atlas, { raw: { width: 128, height: 128, channels: 4 } }).png().toFile(resolve(output, 'texture.png'))
await sharp(light, { raw: { width: 128, height: 128, channels: 4 } }).png().toFile(resolve(output, 'emissive.png'))
console.log(`Adapted ${bones.length} bones, ${bones.reduce((count, bone) => count + bone.cubes.length, 0)} cubes and ${regions.size} isolated UV regions`)
