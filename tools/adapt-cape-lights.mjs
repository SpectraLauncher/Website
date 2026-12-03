import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'

const [folder] = process.argv.slice(2)
if (!folder) throw new Error('Pass the folder containing the cape-light geometry and texture')
const model = JSON.parse(await readFile(resolve(folder, 'geo.json'), 'utf8'))['minecraft:geometry'][0]
const names = (await readdir(folder)).filter(name => name.endsWith('.png'))
if (names.length !== 1) throw new Error('Expected one cape-light PNG texture')
const { data, info } = await sharp(resolve(folder, names[0])).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const density = info.width / model.description.texture_width
if (density !== 4 || info.height / model.description.texture_height !== density) throw new Error('Expected the supplied 4× cape-light texture')
const end = model.bones.findIndex((bone, index) => index > 0 && !bone.parent)
const source = model.bones.slice(0, end < 0 ? undefined : end)
const lights = source.filter(bone => /^light\d+$/.test(bone.name))
if (lights.length !== 7) throw new Error('Expected seven source lamps in the first style')
const shift = point => [point[0], point[1] + 24, point[2]]
const bones = [
  { name: 'cape', pivot: [0, 24, 2], cubes: [] },
  { name: 'light_strand', parent: 'cape', pivot: [0, 24, 2], rotation: [0, 180, 0], cubes: [] },
  { name: 'color_0_cord', parent: 'light_strand', pivot: [0, 24, 2], cubes: [] },
]
const texture = Buffer.alloc(128 * 128 * 4), emissive = Buffer.alloc(texture.length), regions = new Map()
const boxUv = ([u, v], [w, h, d]) => ({ north: [u + d, v + d, w, h], east: [u, v + d, d, h], south: [u + d * 2 + w, v + d, w, h], west: [u + d + w, v + d, d, h], up: [u + d, v, w, d], down: [u + d + w, v + d, w, -d] })
function cube(input, name, channel, glow = false) {
  const result = { ...structuredClone(input), name, origin: shift(input.origin), uv: {} }
  if (result.pivot) result.pivot = shift(result.pivot)
  for (const [face, [u, v, du, dv]] of Object.entries(boxUv(input.uv, input.size))) {
    const x = Math.min(u, u + du) * density, y = Math.min(v, v + dv) * density
    const w = Math.abs(du) * density, h = Math.abs(dv) * density
    if (!w || !h) continue
    const pixels = Buffer.alloc(w * h * 4)
    for (let row = 0; row < h; row++) data.copy(pixels, row * w * 4, ((y + row) * info.width + x) * 4, ((y + row) * info.width + x + w) * 4)
    if (!pixels.some((value, index) => index % 4 === 3 && value)) continue
    const key = [channel, glow, x, y, w, h].join(':')
    if (!regions.has(key)) regions.set(key, { w, h, pixels, glow, faces: [] })
    const uv = { uv: [0, 0], uv_size: [du * density, dv * density] }
    regions.get(key).faces.push(uv)
    result.uv[face] = uv
  }
  return result
}
const cord = source.find(bone => bone.name.startsWith('physics_') && bone.cubes?.length)
bones[2].cubes.push(cube(cord.cubes[0], 'wrapped_cord', 0))
const tracks = {}
for (const [index, light] of lights.entries()) {
  const name = 'lamp_' + (index + 1), channel = 1 + index % 3
  const socket = { name, parent: 'light_strand', pivot: shift(light.pivot), rotation: light.rotation, cubes: light.cubes.map((input, i) => cube(input, name + '_socket_' + i, -1)) }
  const sourceGlow = source.find(bone => bone.parent === light.name && bone.name.startsWith('glow_'))
  const glass = source.find(bone => bone.parent === sourceGlow.name)
  bones.push(socket, { name: `color_${channel}_${name}`, parent: name, pivot: shift(light.pivot), cubes: glass.cubes.map((input, i) => cube(input, name + '_glass_' + i, channel, true)) })
  tracks[name] = { rotation: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i / 4, [0, 0, Number((1.5 * Math.sin((i / 16 + index / 7) * Math.PI * 2)).toFixed(4))]])) }
}
const bins = [{ x: 0, y: 0, w: 64, h: 128, rows: [] }, { x: 64, y: 64, w: 64, h: 64, rows: [] }]
for (const region of [...regions.values()].sort((a, b) => b.h - a.h || b.w - a.w)) {
  let at
  for (const bin of bins) {
    let row = bin.rows.find(row => row.h >= region.h && row.x + region.w <= bin.w)
    const nextY = bin.rows.reduce((sum, row) => sum + row.h, 0)
    if (!row && nextY + region.h <= bin.h && region.w <= bin.w) { row = { x: 0, y: nextY, h: region.h }; bin.rows.push(row) }
    if (!row) continue
    at = [bin.x + row.x, bin.y + row.y]; row.x += region.w; break
  }
  if (!at) throw new Error('The isolated cape-light UV regions do not fit')
  for (let y = 0; y < region.h; y++) {
    const start = ((at[1] + y) * 128 + at[0]) * 4
    region.pixels.copy(texture, start, y * region.w * 4, (y + 1) * region.w * 4)
    if (region.glow) region.pixels.copy(emissive, start, y * region.w * 4, (y + 1) * region.w * 4)
  }
  for (const face of region.faces) face.uv = [at[0] + (face.uv_size[0] < 0 ? region.w : 0), at[1] + (face.uv_size[1] < 0 ? region.h : 0)]
}
const skin = await sharp('public/skins/makotopd-c99628852983.png').ensureAlpha().raw().toBuffer()
for (let y = 0; y < 64; y++) skin.copy(texture, (y * 128 + 64) * 4, y * 64 * 4, (y + 1) * 64 * 4)
const output = resolve('creator-examples/source-overrides/christmas_cape_lights')
await mkdir(output, { recursive: true })
const json = (name, value) => writeFile(resolve(output, name), JSON.stringify(value, null, 2) + '\n')
await json('geometry.json', { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.spectra.christmas_cape_lights', texture_width: 128, texture_height: 128, visible_bounds_width: 6, visible_bounds_height: 5, visible_bounds_offset: [0, 1.25, 0] }, bones }] })
await json('animations.json', { format_version: '1.8.0', animations: { 'animation.spectra.christmas_cape_lights.idle': { loop: true, animation_length: 4, bones: tracks } } })
for (const [name, pixels] of [['texture.png', texture], ['emissive.png', emissive]]) await sharp(pixels, { raw: { width: 128, height: 128, channels: 4 } }).png().toFile(resolve(output, name))
console.log('christmas_cape_lights', bones.length + ' bones, seven lamps, four isolated tint channels')
