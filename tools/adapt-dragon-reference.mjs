import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'

const folder = process.argv[2]
if (!folder) throw new Error('Pass the folder containing geo.json, animaion.json and its texture')
const source = JSON.parse(await readFile(resolve(folder, 'geo.json'), 'utf8'))['minecraft:geometry'][0]
const animation = JSON.parse(await readFile(resolve(folder, 'animaion.json'), 'utf8'))
const picture = (await readdir(folder)).filter(name => name.endsWith('.png'))
if (picture.length !== 1) throw new Error('The reference needs one texture')
const { data } = await sharp(resolve(folder, picture[0])).resize(64, 64, { kernel: 'nearest' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const end = source.bones.findIndex((bone, i) => i > 0 && !bone.parent)
const bones = structuredClone(source.bones.slice(0, end < 0 ? undefined : end))
const oldRoot = bones[0].name, rootName = 'dragon_mount'
const remap = name => name === oldRoot ? rootName : name
const regions = [[0, 64], [0, 0], [64, 64]], normal = [.16, .90, .93]
const atlas = Buffer.alloc(128 * 128 * 4)
for (const [channel, [u, v]] of regions.entries()) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
  const at = (y * 64 + x) * 4, shade = Math.min(255, Math.round(Math.max(data[at], data[at + 1], data[at + 2]) / normal[channel]))
  atlas.set([shade, shade, shade, data[at + 3]], ((y + v) * 128 + x + u) * 4)
}
const skin = await sharp('public/skins/makotopd-c99628852983.png').ensureAlpha().raw().toBuffer()
for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) atlas.set(skin.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4), (y * 128 + x + 64) * 4)
const box = ([u, v], [w, h, d]) => ({ north: { uv: [u + d, v + d], uv_size: [w, h] }, east: { uv: [u, v + d], uv_size: [d, h] }, south: { uv: [u + d * 2 + w, v + d], uv_size: [w, h] }, west: { uv: [u + d + w, v + d], uv_size: [d, h] }, up: { uv: [u + d, v], uv_size: [w, d] }, down: { uv: [u + d + w, v], uv_size: [w, -d] } })
const shiftY = point => [point[0], point[1] + 24, point[2]]
for (const bone of bones) {
  bone.name = remap(bone.name)
  bone.parent = bone.parent ? remap(bone.parent) : 'body'
  if (bone.pivot) bone.pivot = shiftY(bone.pivot)
  const channel = Number(bone.name.match(/^color_(\d)/)?.[1] ?? 0), [u, v] = regions[channel]
  for (const [index, cube] of (bone.cubes || []).entries()) {
    cube.name = bone.name + '_' + index
    cube.origin = shiftY(cube.origin)
    if (cube.pivot) cube.pivot = shiftY(cube.pivot)
    cube.uv = box(cube.uv, cube.size)
    for (const [face, uv] of Object.entries(cube.uv)) {
      if (!uv.uv_size[0] || !uv.uv_size[1]) { delete cube.uv[face]; continue }
      uv.uv = [uv.uv[0] + u, uv.uv[1] + v]
    }
  }
}
const clip = Object.values(animation.animations).find(clip => clip.animation_length === 5)
const names = new Set(bones.map(bone => bone.name))
const tracks = Object.fromEntries(Object.entries(clip.bones).filter(([name]) => names.has(remap(name))).map(([name, channels]) => [remap(name), Object.fromEntries(Object.entries(channels).map(([channel, value]) => [channel, typeof value === 'number' ? { '0': [value, value, value] } : value]))]))
bones.unshift({ name: 'body', pivot: [0, 24, 0] })
const output = resolve('creator-examples/source-overrides/ender_dragon_wings')
await mkdir(output, { recursive: true })
await writeFile(resolve(output, 'geometry.json'), JSON.stringify({ format_version: '1.12.0', 'minecraft:geometry': [{ description: { ...source.description, identifier: 'geometry.spectra.ender_dragon_wings', texture_width: 128, texture_height: 128 }, bones }] }, null, 2) + '\n')
await writeFile(resolve(output, 'animations.json'), JSON.stringify({ format_version: '1.8.0', animations: { 'animation.spectra.ender_dragon_wings.idle': { loop: true, animation_length: 5, bones: tracks } } }, null, 2) + '\n')
await sharp(atlas, { raw: { width: 128, height: 128, channels: 4 } }).png().toFile(resolve(output, 'texture.png'))
await sharp(Buffer.alloc(atlas.length), { raw: { width: 128, height: 128, channels: 4 } }).png().toFile(resolve(output, 'emissive.png'))
console.log(`Adapted ${bones.length} bones from the reference's first variant`)
