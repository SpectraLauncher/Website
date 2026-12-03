import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'

const [folder] = process.argv.slice(2)
if (!folder) throw new Error('Pass the fire-cloak source folder')
const { data: fire, info } = await sharp(resolve(folder, 'skin-black white.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
if (info.width !== 44 || info.height !== 272) throw new Error('Expected eight 44×34 flame frames')
const texture = Buffer.alloc(128 * 128 * 4), emissive = Buffer.alloc(texture.length)
const skin = await sharp('public/skins/makotopd-c99628852983.png').ensureAlpha().raw().toBuffer()
for (let y = 0; y < 64; y++) skin.copy(texture, (y * 128 + 64) * 4, y * 64 * 4, (y + 1) * 64 * 4)
const bones = [{ name: 'cape', pivot: [0, 24, 2], cubes: [] }], tracks = {}
let minY = 32
for (let frame = 0; frame < 8; frame++) for (let y = 0; y < 32; y++) for (let x = 0; x < 20; x++) if (fire[((frame * 34 + y + 2) * 44 + x + 2) * 4 + 3]) minY = Math.min(minY, y)
const height = 32 - minY
const bins = [{ x: 0, y: 0, w: 64, h: 128, rowX: 0, rowY: 0 }, { x: 64, y: 64, w: 64, h: 64, rowX: 0, rowY: 0 }]
for (let frame = 0; frame < 8; frame++) for (let channel = 0; channel < 2; channel++) {
  let at
  for (const bin of bins) {
    if (bin.rowX + 20 > bin.w) { bin.rowX = 0; bin.rowY += height }
    if (bin.rowY + height > bin.h) continue
    at = [bin.x + bin.rowX, bin.y + bin.rowY]; bin.rowX += 20; break
  }
  if (!at) throw new Error('Flame masks do not fit the atlas')
  for (let y = 0; y < height; y++) for (let x = 0; x < 20; x++) {
    const src = ((frame * 34 + minY + y + 2) * 44 + x + 2) * 4, dst = ((at[1] + y) * 128 + at[0] + x) * 4
    const shade = fire[src]
    if ((shade >= 210 ? 1 : 0) !== channel) continue
    const pixel = [shade, shade, shade, fire[src + 3]]
    texture.set(pixel, dst); emissive.set(pixel, dst)
  }
  const name = `color_${channel}_flame_${frame}`
  bones.push({ name, parent: 'cape', pivot: [0, 24, 2], cubes: [{ name, origin: [-5, 8, 3.065 + channel * .004], size: [10, height / 2, 0], uv: { south: { uv: at, uv_size: [20, height] } } }] })
  const off = [0, 0, 0], on = [1, 1, 1]
  const scale = { 0: frame === 0 ? on : off, 1: frame === 0 ? { pre: off, post: on } : off }
  if (frame > 0) scale[frame / 8] = { pre: off, post: on }
  scale[(frame + 1) / 8] = { pre: on, post: off }
  tracks[name] = { scale }
}
const output = resolve('creator-examples/source-overrides/fire_cloak_overlay')
await mkdir(output, { recursive: true })
const json = (name, value) => writeFile(resolve(output, name), JSON.stringify(value, null, 2) + '\n')
await json('geometry.json', { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.spectra.fire_cloak_overlay', texture_width: 128, texture_height: 128, visible_bounds_width: 6, visible_bounds_height: 5, visible_bounds_offset: [0, 1.25, 0] }, bones }] })
await json('animations.json', { format_version: '1.8.0', animations: { 'animation.spectra.fire_cloak_overlay.idle': { loop: true, animation_length: 1, bones: tracks } } })
for (const [name, data] of [['texture.png', texture], ['emissive.png', emissive]]) await sharp(data, { raw: { width: 128, height: 128, channels: 4 } }).png().toFile(resolve(output, name))
console.log('fire_cloak_overlay', bones.length + ' bones')
