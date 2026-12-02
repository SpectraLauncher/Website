import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = resolve(root, 'creator-examples/blockbench')
const round = value => Math.round(value * 10000) / 10000
const vec = values => values.map(round)
const uuid = name => { const h = createHash('sha256').update('spectra-examples-v1:' + name).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}` }
const sides = ['north', 'east', 'south', 'west', 'up', 'down']
const palette = {
  graphite: '#263440', dark: '#15202c', steel: '#75899a', silver: '#c4d6db', white: '#eaf2ee', cream: '#fff2c9',
  gold: '#e6ae3b', goldLight: '#ffcf60', goldDark: '#a66f27', warmGlow: '#fff2a1', cyan: '#66dfe6', cyanGlow: '#a1ffff',
  teal: '#287f90', navy: '#314865', red: '#b52840', redLight: '#e84955', redDark: '#6e1d35', horn: '#ffccac',
  purple: '#8a66c9', violetGlow: '#c9a6ff', leather: '#684c44', copper: '#b77851', blue: '#719abc', black: '#101821',
  brass: '#c9973f', brassDark: '#7d5a26', ember: '#e0672a', emberGlow: '#ffb347', lantern: '#c8323c', paper: '#f6e2b3',
  boneDark: '#2b1c24', mint: '#a9f0dc', lilac: '#b39ddb', fairyGlow: '#f3f0ff', blossom: '#f7a8c4', blossomLight: '#ffd6e6', blossomCore: '#ffe08a', bark: '#5a3a2e',
}
const glowing = new Set(['warmGlow', 'cyanGlow', 'violetGlow', 'emberGlow', 'fairyGlow'])
const colorNames = Object.keys(palette)
const glyphs = [
  ['11100','00100','11110','10000','10111'], ['00100','10101','11111','00100','01110'],
  ['11011','01010','01110','01000','11100'], ['10001','11101','00100','10111','10001'],
  ['01110','01000','11011','00010','11110'], ['10100','00111','11100','00101','10111'],
  ['11110','00010','01110','01000','11011'], ['01001','11011','01100','00110','11010'],
  ['11100','10110','00101','11101','00111'], ['10010','11010','01111','01000','11101'],
  ['00111','10100','11110','00010','11011'], ['11001','01011','11100','10011','10101'],
  ['10110','11100','00101','01111','11000'], ['01010','11001','01111','00100','11110'],
  ['11101','10001','10111','00100','11011'], ['10111','00100','11101','01001','01110'],
]
const rgba = hex => [...hex.match(/\w\w/g).map(value => parseInt(value, 16)), 255]
const atlas = Buffer.alloc(128 * 128 * 4), emissive = Buffer.alloc(atlas.length)
const pixel = (buffer, x, y, color) => { if (x >= 0 && x < 128 && y >= 0 && y < 128) buffer.set(color, (y * 128 + x) * 4) }
for (const [index, name] of colorNames.entries()) {
  const color = rgba(palette[name]), left = index % 8 * 8, top = Math.floor(index / 8) * 8
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const shade = ((x * 7 + y * 3 + index) % 11 - 5) / 220
    const painted = color.map((value, i) => i === 3 ? value : Math.min(255, Math.round(value * (1 + shade))))
    pixel(atlas, left + x, top + y, painted)
    if (glowing.has(name)) pixel(emissive, left + x, top + y, painted)
  }
}
for (const [index, glyph] of glyphs.entries()) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (glyph[y][x] === '1') {
  const px = index % 8 * 8 + x + 1, py = 64 + Math.floor(index / 8) * 8 + y + 1
  pixel(atlas, px, py, [218, 246, 255, 255]); pixel(emissive, px, py, [218, 246, 255, 255])
}
const skin = await sharp(resolve(root, 'public/skins/makotopd-c99628852983.png')).ensureAlpha().raw().toBuffer()
for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) pixel(atlas, x + 64, y, skin.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4))
const png = data => sharp(data, { raw: { width: 128, height: 128, channels: 4 } }).png().toBuffer()
const atlasPng = await png(atlas), emissivePng = await png(emissive)
const colorUv = name => { const i = colorNames.indexOf(name); if (i < 0) throw new Error('Unknown palette color ' + name); return { uv: [i % 8 * 8 + 1, Math.floor(i / 8) * 8 + 1], uv_size: [6, 6] } }
const faces = name => Object.fromEntries(sides.map(side => [side, colorUv(name)]))
const glyphUv = index => ({ uv: [index % 8 * 8, 64 + Math.floor(index / 8) * 8], uv_size: [8, 8] })

class Model {
  constructor(id, title, category, slot, attachment, length = 4) { Object.assign(this, { id, title, category, slot, attachment, length, bones: [], tracks: {} }) }
  bone(name, parent, pivot = [0, 24, 0], rotation = [0, 0, 0]) { const bone = { name, ...(parent ? { parent } : {}), pivot: vec(pivot), ...(rotation.some(Boolean) ? { rotation: vec(rotation) } : {}), cubes: [] }; this.bones.push(bone); return bone }
  cube(bone, name, origin, size, color, options = {}) { bone.cubes.push({ name, origin: vec(origin), size: vec(size), uv: faces(color), ...options }); return bone.cubes.at(-1) }
  glyph(bone, index, center, size = 1.8) { bone.cubes.push({ name: 'rune_' + (index + 1), origin: vec([center[0] - size / 2, center[1] - size / 2, center[2] - .015]), size: [size, size, .03], uv: { north: glyphUv(index % 16), south: glyphUv(index % 16) } }) }
  animate(bone, channel, points) { const track = this.tracks[bone.name] ??= {}; track[channel] = Object.fromEntries(points.map(([time, value]) => [String(round(time)), vec(value)])) }
  animation() { return { format_version: '1.8.0', animations: { [`animation.spectra.${this.id}.idle`]: { loop: true, animation_length: this.length, bones: this.tracks } } } }
  geometry() { return { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: `geometry.spectra.${this.id}`, texture_width: 128, texture_height: 128, visible_bounds_width: 6, visible_bounds_height: 5, visible_bounds_offset: [0, 1.25, 0] }, bones: this.bones }] } }
}

function minerHelmet() {
  const m = new Model('miner_helmet', 'Miner helmet', 'head', 'head', 'head')
  const head = m.bone('head', null), shell = m.bone('helmet_shell', head.name)
  m.cube(shell, 'reinforced_brim', [-5, 30.9, -5.2], [10, .7, 10.1], 'goldDark')
  m.cube(shell, 'yellow_shell', [-4.6, 31.6, -4.6], [9.2, 3.2, 9.2], 'gold')
  m.cube(shell, 'rounded_top_step', [-3.6, 34.8, -3.8], [7.2, .65, 7.6], 'goldLight')
  m.cube(shell, 'centre_ridge', [-.65, 35.1, -3.9], [1.3, .7, 7.8], 'goldLight')
  for (const sign of [-1, 1]) {
    m.cube(shell, 'side_rail_' + sign, [sign < 0 ? -4.9 : 4.5, 32.3, -3.1], [.4, .55, 6.2], 'goldDark')
    for (const z of [-3.6, 2.8]) m.cube(shell, 'rivet_' + sign + '_' + z, [sign < 0 ? -4.98 : 4.7, 31.3, z], [.28, .3, .3], 'silver')
  }
  const lamp = m.bone('headlamp', shell.name, [0, 33.2, -4.9])
  m.cube(lamp, 'lamp_housing', [-1.65, 31.95, -5.8], [3.3, 2.6, 1.1], 'graphite')
  m.cube(lamp, 'lamp_metal_rim', [-1.32, 32.18, -6.08], [2.64, 2.14, .3], 'silver')
  m.cube(lamp, 'emissive_lens', [-1, 32.4, -6.25], [2, 1.7, .22], 'warmGlow')
  m.cube(lamp, 'lens_highlight', [-.7, 33.35, -6.28], [.55, .4, .05], 'white')
  m.animate(lamp, 'scale', [[0, [1, 1, 1]], [2, [1.035, 1.035, 1]], [4, [1, 1, 1]]])
  return m
}
function devilHorns() {
  const m = new Model('devil_horns', 'Devil horns', 'head', 'head', 'head')
  const rootBone = m.bone('head', null)
  m.cube(rootBone, 'thin_headband', [-4.35, 31.3, -4.35], [8.7, .5, 8.7], 'dark')
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left'
    const horn = m.bone(side + '_horn', rootBone.name, [sign * 3.5, 31.4, 0], [0, 0, -sign * 13])
    m.cube(horn, side + '_socket', [sign * 3.5 - 1.35, 31.4, -1.35], [2.7, .65, 2.7], 'redDark')
    m.cube(horn, side + '_base', [sign * 3.5 - 1.05, 32, -1.05], [2.1, 3.3, 2.1], 'red')
    const mid = m.bone(side + '_curve', horn.name, [sign * 3.5, 35, 0], [0, 0, sign * 27])
    m.cube(mid, side + '_middle', [sign * 3.5 - .8, 34.9, -.8], [1.6, 2.8, 1.6], 'redLight')
    const tip = m.bone(side + '_tip', mid.name, [sign * 3.5, 37.4, 0], [0, 0, sign * 24])
    m.cube(tip, side + '_tip_base', [sign * 3.5 - .5, 37.3, -.5], [1, 1.8, 1], 'red')
    m.cube(tip, side + '_point', [sign * 3.5 - .22, 39, -.22], [.44, 1.1, .44], 'horn')
    m.animate(horn, 'rotation', [[0, [0, 0, 0]], [2, [0, 0, sign * 2]], [4, [0, 0, 0]]])
  }
  return m
}
function katana() {
  const m = new Model('back_katana', 'Back katana', 'back', 'back', 'body')
  const body = m.bone('body', null), mount = m.bone('back_harness', body.name)
  m.cube(mount, 'harness_plate', [-2.4, 17.5, 2.35], [4.8, 5.2, .6], 'leather')
  for (const y of [18.1, 21.1]) m.cube(mount, 'gold_mount_' + y, [-2.8, y, 2.7], [5.6, .7, .6], 'goldDark')
  const sword = m.bone('katana', body.name, [0, 20, 4], [0, 0, -34])
  m.cube(sword, 'scabbard', [-.85, 7, 3.2], [1.7, 20, 1.6], 'navy')
  m.cube(sword, 'scabbard_edge', [-.88, 8, 4.77], [1.76, 17.9, .18], 'teal')
  m.cube(sword, 'scabbard_tip', [-1, 6.65, 3.05], [2, 1.2, 1.9], 'goldDark')
  m.cube(sword, 'scabbard_collar', [-1.05, 25.9, 3], [2.1, 1.1, 2], 'gold')
  m.cube(sword, 'blade_collar', [-.5, 27, 3.5], [1, .9, 1], 'silver')
  m.cube(sword, 'tsuba_guard', [-2.2, 27.8, 2.5], [4.4, .55, 3], 'goldLight')
  m.cube(sword, 'handle_core', [-.75, 28.35, 3.3], [1.5, 6.4, 1.4], 'dark')
  for (let i = 0; i < 6; i++) m.cube(sword, 'handle_wrap_' + (i + 1), [-.82, 28.5 + i * .98, 3.23], [1.64, .4, 1.54], 'teal')
  m.cube(sword, 'pommel', [-.88, 34.7, 3.18], [1.76, .6, 1.64], 'gold')
  m.animate(sword, 'rotation', [[0, [0, 0, 0]], [2, [0, 0, 1.2]], [4, [0, 0, 0]]])
  return m
}
function wings() {
  const m = new Model('skyfeather_wings', 'Skyfeather wings', 'back', 'back', 'body')
  const body = m.bone('body', null)
  m.cube(body, 'back_mount', [-2, 18.5, 2.3], [4, 5, 1.4], 'graphite')
  m.cube(body, 'mount_crystal', [-.7, 20.1, 3.7], [1.4, 1.8, .45], 'cyanGlow')
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left', wing = m.bone(side + '_wing', body.name, [sign * 1.8, 22, 3.5], [0, -sign * 12, 0])
    m.cube(wing, 'hinge_' + side, [sign * 1.8 - .9, 21.2, 2.8], [1.8, 1.8, 1.8], 'gold')
    const spine = m.bone(side + '_spine', wing.name, [sign * 2, 22.4, 3.5], [0, 0, -sign * 16])
    m.cube(spine, 'swept_spine_' + side, [sign < 0 ? -16.8 : 2, 22.1, 3.1], [14.8, .95, 1.1], 'navy')
    for (let i = 0; i < 7; i++) {
      const x = sign * (3.4 + i * 1.9), length = 6.8 + Math.sin((i + 1) / 8 * Math.PI) * 5
      const feather = m.bone(side + '_feather_' + (i + 1), spine.name, [x, 22.3, 3.5], [0, 0, -sign * (12 + i * 3)])
      m.cube(feather, 'feather_' + side + '_' + i, [x - 1, 22.3 - length, 3], [2, length, .85], i % 2 ? 'silver' : 'white')
      m.cube(feather, 'cyan_tip_' + side + '_' + i, [x - .77, 21.35 - length, 2.95], [1.54, 2.4, .95], i % 3 ? 'cyan' : 'cyanGlow')
    }
    m.animate(wing, 'rotation', [[0, [0, sign * 5, sign * 2]], [1, [0, -sign * 8, -sign * 3]], [2, [0, sign * 5, sign * 2]], [3, [0, -sign * 8, -sign * 3]], [4, [0, sign * 5, sign * 2]]])
  }
  return m
}
function cuff(m, arm, width, enchanted = false) {
  const center = -4 - width / 2, left = -4 - width - .4, right = -3.6
  const band = m.bone(enchanted ? 'rune_cuff' : 'bracelet_band', arm.name, [center, 14.5, 0])
  m.cube(band, 'outer_edge', [left, 13.4, -2.4], [.45, 2.2, 4.8], enchanted ? 'graphite' : 'gold')
  m.cube(band, 'inner_edge', [right - .45, 13.4, -2.4], [.45, 2.2, 4.8], enchanted ? 'graphite' : 'gold')
  for (const z of [-2.4, 1.95]) m.cube(band, 'wrist_band_' + z, [left + .45, 13.4, z], [right - left - .9, 2.2, .45], enchanted ? 'graphite' : 'gold')
  m.cube(band, 'gem_frame', [center - .95, 13.45, -2.75], [1.9, 2.1, .45], 'goldDark')
  m.cube(band, 'gem', [center - .6, 13.8, -2.98], [1.2, 1.4, .3], enchanted ? 'violetGlow' : 'cyanGlow')
  return band
}
function bracelet(width = 3) {
  const m = new Model('crystal_bracelet', 'Crystal bracelet', 'arms', null, 'right_arm')
  const arm = m.bone('right_arm', null, [-5, 22, 0]); cuff(m, arm, width)
  return m
}
function runeMotion(m, bone, phase, sample, segments = 32) {
  const position = [], rotation = [], scale = []
  for (let i = 0; i <= segments; i++) {
    const time = i / segments * m.length, p = (i / segments + phase) % 1
    const value = sample(p)
    position.push([time, value.position]); rotation.push([time, value.rotation || [0, 0, 0]])
    const s = p < .82 ? Math.sin(Math.PI * Math.min(1, p / .82)) ** .65 : 0
    scale.push([time, [s, s, s]])
  }
  m.animate(bone, 'position', position); m.animate(bone, 'rotation', rotation); m.animate(bone, 'scale', scale)
}
function enchantedArm(width = 3) {
  const m = new Model('enchanted_arm', 'Enchanted arm', 'arms', null, 'right_arm')
  const arm = m.bone('right_arm', null, [-5, 22, 0]); cuff(m, arm, width, true)
  const center = -4 - width / 2
  for (let i = 0; i < 12; i++) {
    const bone = m.bone('rune_' + String(i + 1).padStart(2, '0'), arm.name, [center, 18, 0])
    m.glyph(bone, i, [center, 18, 0], 2.4)
    runeMotion(m, bone, i / 12, p => { const angle = p * Math.PI * 3 + i * .7, radius = 4.4 - Math.min(1, p / .82); return { position: [Math.cos(angle) * radius, -4 + p * 11, Math.sin(angle) * radius], rotation: [0, -angle * 180 / Math.PI + 90, Math.sin(angle) * 12] } })
  }
  return m
}
function enchant(id, intense = false) {
  const m = new Model(id, intense ? 'Arcane convergence' : 'Enchant pull', 'particles', 'particles', 'body', intense ? 3 : 4)
  const body = m.bone('body', null)
  const count = intense ? 24 : 16, radius = intense ? 28 : 20
  for (let i = 0; i < count; i++) {
    const bone = m.bone('rune_' + String(i + 1).padStart(2, '0'), body.name, [0, 17, 0])
    m.glyph(bone, i, [0, 17, 0], intense ? 2.4 : 1.8)
    const a = i / count * Math.PI * 2, vertical = Math.sin(i * 2.39996) * .65
    runeMotion(m, bone, i / count, p => {
      const k = Math.min(1, p / .82), r = radius * (1 - k) + 2.4
      return { position: [Math.cos(a) * r, vertical * r, Math.sin(a) * r], rotation: [0, -a * 180 / Math.PI + 90, intense ? Math.sin(p * Math.PI * 2) * 20 : 0] }
    })
  }
  return m
}

const loop = (count, sample) => Array.from({ length: count + 1 }, (_, i) => [i / count, sample(i / count)])
function clockworkWings() {
  const m = new Model('clockwork_wings', 'Clockwork wings', 'back', 'back', 'body')
  const body = m.bone('body', null)
  m.cube(body, 'back_plate', [-2.3, 17.4, 2.05], [4.6, 6.2, .7], 'brassDark')
  for (const y of [17.9, 22.6]) m.cube(body, 'plate_bolt_' + y, [-1.9, y, 2.7], [3.8, .45, .3], 'brass')
  // A gear made of rotated teeth around one pivot; the idle spins the whole bone.
  const gear = m.bone('gear', body.name, [0, 20.5, 3.15])
  m.cube(gear, 'gear_disc', [-1.25, 19.25, 2.75], [2.5, 2.5, .6], 'brass')
  m.cube(gear, 'gear_axle', [-.45, 20.05, 3.3], [.9, .9, .35], 'cyanGlow')
  for (let i = 0; i < 8; i++) m.cube(gear, 'gear_tooth_' + (i + 1), [-.35, 21.6, 2.8], [.7, .75, .5], 'brassDark', { pivot: [0, 20.5, 3.05], rotation: [0, 0, i * 45] })
  m.animate(gear, 'rotation', loop(4, t => [0, 0, -360 * t]).map(([t, v]) => [t * m.length, v]))
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left'
    const wing = m.bone(side + '_wing', body.name, [sign * 2.2, 21.4, 3.1], [0, -sign * 14, 0])
    m.cube(wing, side + '_shoulder_joint', [sign * 2.2 - .8, 20.6, 2.6], [1.6, 1.6, 1.2], 'brass')
    m.cube(wing, side + '_upper_strut', [sign < 0 ? -13.6 : 2.6, 21.1, 2.85], [11, .9, .8], 'brass', { pivot: [sign * 2.6, 21.5, 3.25], rotation: [0, 0, -sign * 9] })
    m.cube(wing, side + '_strut_rivet', [sign * 13 - .4, 22.4, 2.7], [.8, .8, .3], 'brassDark')
    for (let i = 0; i < 4; i++) {
      const x = sign * (3.6 + i * 2.7), length = 10.5 - i * 1.6
      const blade = m.bone(`${side}_blade_${i + 1}`, wing.name, [x, 21.7 + i * .55, 3.3], [0, 0, -sign * (8 + i * 11)])
      m.cube(blade, `${side}_blade_plate_${i + 1}`, [x - 1.15, 21.7 + i * .55 - length, 3.05], [2.3, length, .45], i % 2 ? 'silver' : 'steel')
      m.cube(blade, `${side}_blade_vent_${i + 1}`, [x - .3, 21.7 + i * .55 - length + .9, 3.52], [.6, length - 2.2, .08], 'cyanGlow')
      m.cube(blade, `${side}_blade_tip_${i + 1}`, [x - 1.15, 21.7 + i * .55 - length - .55, 3.05], [2.3, .55, .45], 'brassDark')
      m.animate(blade, 'rotation', loop(8, t => [0, 0, -sign * 5 * Math.sin((t + i * .08) * Math.PI * 2)]).map(([t, v]) => [t * m.length, v]))
    }
    m.animate(wing, 'rotation', loop(8, t => [0, sign * 9 * Math.sin(t * Math.PI * 2), sign * 2.5 * Math.sin(t * Math.PI * 2)]).map(([t, v]) => [t * m.length, v]))
  }
  return m
}
function squareHalo() {
  const m = new Model('square_halo', 'Square halo', 'head', 'head', 'head')
  const head = m.bone('head', null)
  const halo = m.bone('halo', head.name, [0, 34.5, 0])
  const half = 4, bar = .8, y = 34.2, height = .6
  m.cube(halo, 'front_bar', [-half, y, -half], [half * 2, height, bar], 'warmGlow')
  m.cube(halo, 'back_bar', [-half, y, half - bar], [half * 2, height, bar], 'warmGlow')
  m.cube(halo, 'right_bar', [-half, y, -half + bar], [bar, height, half * 2 - bar * 2], 'warmGlow')
  m.cube(halo, 'left_bar', [half - bar, y, -half + bar], [bar, height, half * 2 - bar * 2], 'warmGlow')
  m.animate(halo, 'rotation', loop(4, t => [0, 360 * t, 0]).map(([t, v]) => [t * m.length, v]))
  m.animate(halo, 'position', loop(8, t => [0, .3 * Math.sin(t * Math.PI * 2), 0]).map(([t, v]) => [t * m.length, v]))
  return m
}
function lanternFamiliar() {
  // A free bone, like the bundled Wisp: it floats beside the player instead of following a body part.
  const m = new Model('lantern_familiar', 'Lantern familiar', 'companion', 'companion', 'lantern')
  const x = -12.5, z = 1.5
  const lantern = m.bone('lantern', null, [x, 31.5, z])
  m.cube(lantern, 'top_cap', [x - 2.5, 32.1, z - 2.5], [5, .7, 5], 'brassDark')
  m.cube(lantern, 'bottom_cap', [x - 2.5, 26.9, z - 2.5], [5, .7, 5], 'brassDark')
  m.cube(lantern, 'paper_body', [x - 2.1, 27.6, z - 2.1], [4.2, 4.5, 4.2], 'lantern')
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.cube(lantern, `rib_${dx}_${dz}`, [x + dx * 2.1 - .25, 27.6, z + dz * 2.1 - .25], [.5, 4.5, .5], 'brass')
  for (const [name, origin, size] of [
    ['window_front', [x - 1.2, 28.5, z - 2.2], [2.4, 2.7, .12]], ['window_back', [x - 1.2, 28.5, z + 2.08], [2.4, 2.7, .12]],
    ['window_right', [x - 2.2, 28.5, z - 1.2], [.12, 2.7, 2.4]], ['window_left', [x + 2.08, 28.5, z - 1.2], [.12, 2.7, 2.4]],
  ]) m.cube(lantern, name, origin, size, 'emberGlow')
  m.cube(lantern, 'handle_left', [x - 1.6, 32.8, z - .25], [.45, 1.6, .5], 'brass')
  m.cube(lantern, 'handle_right', [x + 1.15, 32.8, z - .25], [.45, 1.6, .5], 'brass')
  m.cube(lantern, 'handle_bar', [x - 1.6, 34.4, z - .25], [3.2, .45, .5], 'brass')
  const tassel = m.bone('tassel', lantern.name, [x, 26.9, z])
  m.cube(tassel, 'tassel_cord', [x - .15, 25.1, z - .15], [.3, 1.8, .3], 'brass')
  m.cube(tassel, 'tassel_knot', [x - .4, 24.6, z - .4], [.8, .55, .8], 'paper')
  m.cube(tassel, 'tassel_threads', [x - .55, 23.2, z - .55], [1.1, 1.4, 1.1], 'lantern')
  m.animate(lantern, 'position', loop(8, t => [0, .8 * Math.sin(t * Math.PI * 2), 0]).map(([t, v]) => [t * m.length, v]))
  m.animate(lantern, 'rotation', loop(8, t => [0, 12 * Math.sin(t * Math.PI * 2), 3 * Math.sin(t * Math.PI * 4)]).map(([t, v]) => [t * m.length, v]))
  m.animate(tassel, 'rotation', loop(8, t => [10 * Math.sin((t - .12) * Math.PI * 2), 0, 7 * Math.sin((t - .12) * Math.PI * 4)]).map(([t, v]) => [t * m.length, v]))
  return m
}

/** x origin of a cube that runs `length` outward from `from` on the given side (left +x, right -x). */
const outward = (sign, from, length) => sign > 0 ? from : -from - length
const wave = (count, value) => loop(count, value).map(([t, v]) => [t * 4, v])
function demonWings() {
  const m = new Model('demon_wings', 'Demon wings', 'back', 'back', 'body')
  const body = m.bone('body', null)
  m.cube(body, 'spine_mount', [-1.6, 18, 2.05], [3.2, 5.5, .8], 'boneDark')
  // Stepped membrane under a bone; local -y points toward the next finger, so each step fills the gap.
  const membrane = (bone, name, from, length, depth, z, color, sign, grow = true) => {
    for (let j = 0; j < 4; j++) {
      const d = depth * (grow ? j + 1 : 4 - j) / 4
      m.cube(bone, name + '_' + (j + 1), [outward(sign, from + j * length / 4, length / 4), 22.3 - d, z], [length / 4, d, .22], color)
    }
  }
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left'
    const wing = m.bone(side + '_wing', body.name, [sign * 1.6, 22.4, 3.2], [0, -sign * 22, 0])
    m.cube(wing, side + '_shoulder', [sign * 1.6 - .7, 21.7, 2.8], [1.4, 1.4, 1], 'boneDark')
    const arm = m.bone(side + '_arm', wing.name, [sign * 1.6, 22.4, 3.2], [0, 0, -sign * 34])
    m.cube(arm, side + '_upper_bone', [outward(sign, 1.6, 6.6), 22, 2.95], [6.6, .85, .7], 'boneDark')
    membrane(arm, side + '_arm_membrane', 1.6, 6.6, 3.4, 3.3, 'redDark', sign, false)
    const fore = m.bone(side + '_forearm', arm.name, [sign * 8.2, 22.4, 3.2], [0, 0, sign * 30])
    m.cube(fore, side + '_fore_bone', [outward(sign, 8.2, 7.6), 22.05, 2.98], [7.6, .75, .65], 'boneDark')
    m.cube(fore, side + '_wrist_claw', [sign * 15.8 - .3, 22.6, 2.95], [.6, 1.5, .6], 'horn')
    membrane(fore, side + '_fore_membrane', 8.2, 7.6, 3, 3.31, 'redDark', sign, false)
    const lengths = [9.5, 8.4, 6.8]
    for (let i = 0; i < 3; i++) {
      const length = lengths[i], id = side + '_finger_' + (i + 1)
      const finger = m.bone(id, fore.name, [sign * 15.8, 22.4, 3.2], [0, 0, sign * (12 + i * 28)])
      m.cube(finger, id + '_bone', [outward(sign, 15.8, length), 22.1, 3], [length, .5, .55], 'boneDark')
      m.cube(finger, id + '_claw', [outward(sign, 15.8 + length, .9), 22.05, 2.98], [.9, .6, .6], 'horn')
      membrane(finger, id + '_membrane', 15.8, length, length * (i === 2 ? .85 : .55), 3.28 + i * .03, i % 2 ? 'redLight' : 'red', sign)
      m.animate(finger, 'rotation', wave(8, t => [0, 0, sign * 5 * Math.sin((t - .1) * Math.PI * 2)]))
    }
    m.animate(wing, 'rotation', wave(8, t => [0, sign * 12 * Math.sin(t * Math.PI * 2), sign * 3 * Math.sin(t * Math.PI * 2)]))
    m.animate(fore, 'rotation', wave(8, t => [0, 0, sign * 6 * Math.sin((t - .05) * Math.PI * 2)]))
  }
  return m
}
/**
 * A texture of its own for flat, painted cosmetics: the reference skin stays on the
 * right half for the Blockbench project, the pixel art goes into the left 64 x 64.
 */
async function paintedTexture(paint) {
  const color = Buffer.alloc(128 * 128 * 4), light = Buffer.alloc(color.length)
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) pixel(color, x + 64, y, skin.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4))
  const put = (x, y, hex, glow = false) => { if (x < 0 || x > 63) return; pixel(color, x, y, rgba(hex)); if (glow) pixel(light, x, y, rgba(hex)) }
  paint(put)
  return { png: await png(color), emissive: await png(light) }
}
/**
 * Paints one wing at (left, top) and its mirror image at (mirror, top), so both sides read the same
 * from behind. Art is drawn with y up; the back face shows texture rows bottom to top.
 */
function paintPair(put, art, width, height, left, mirror, top) {
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const value = art(x, y)
    if (!value) continue
    put(left + x, top + height - 1 - y, value[0], value[1])
    put(mirror + width - 1 - x, top + height - 1 - y, value[0], value[1])
  }
}
/**
 * A flat plane with one textured face, drawn from both sides. Two faces in the same place
 * would fight for the same pixels and show each other's mirror image.
 */
const flat = (u, v, w, h) => ({ south: { uv: [u, v], uv_size: [w, h] } })
const inside = (art, w, h) => (x, y) => x >= 0 && y >= 0 && x < w && y < h && art(x, y)
function line(x0, y0, x1, y1, plot) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
  for (let i = 0; i <= steps; i++) plot(Math.round(x0 + (x1 - x0) * i / steps), Math.round(y0 + (y1 - y0) * i / steps))
}

/** Puts a flat plane in a bone; color layers sit .01 nearer the viewer behind the player so they never fight the base. */
const plane = (bone, name, origin, size, uv, layer = 0) => bone.cubes.push({ name, origin: [origin[0], origin[1], origin[2] + layer * .01], size: [size[0], size[1], 0], uv })
function blossomWings() {
  const m = new Model('blossom_wings', 'Blossom wings', 'back', 'back', 'body')
  m.channels = [{ label: 'Petals', default: '#f7a8c4' }]
  const W = 18, H = 16
  const shape = (x, y) => {
    const t = x / (W - 1), top = Math.round(6 - t * 6), bottom = Math.round(15 - t * 7) - (x % 4 === 1 ? 1 : 0)
    return y >= top && y <= bottom && !(t > .88 && y > top + 3)
  }
  const flowers = [[3, 11], [6, 7], [9, 10], [12, 5], [5, 14], [14, 8], [11, 2], [8, 4], [16, 3], [2, 8]]
  const twigs = new Set()
  line(0, 13, 15, 2, (x, y) => twigs.add(x + ',' + y))
  line(7, 8, 9, 12, (x, y) => twigs.add(x + ',' + y))
  line(11, 5, 13, 9, (x, y) => twigs.add(x + ',' + y))
  const edge = (x, y) => shape(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inside(shape, W, H)(x + dx, y + dy))
  const core = (x, y) => flowers.some(([fx, fy]) => fx === x && fy === y)
  // Base: what keeps its color whatever the player picks.
  const base = (x, y) => !shape(x, y) ? null : edge(x, y) ? ['#5b3446'] : core(x, y) ? ['#ffe08a'] : twigs.has(x + ',' + y) ? ['#5a3a2e'] : null
  // Petals in white and greys: the chosen color multiplies them.
  const petals = (x, y) => {
    if (!shape(x, y) || base(x, y)) return null
    if (flowers.some(([fx, fy]) => Math.abs(fx - x) + Math.abs(fy - y) === 1)) return ['#ffffff']
    return [y < 6 + (x % 3) ? '#ffffff' : (x + y) % 5 === 0 ? '#dcdcdc' : '#f0f0f0']
  }
  m.texture = paintedTexture(put => { paintPair(put, base, W, H, 0, 24, 0); paintPair(put, petals, W, H, 0, 24, 18) })
  const body = m.bone('body', null)
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left', u = sign > 0 ? 0 : 24
    const wing = m.bone(side + '_wing', body.name, [sign * 1, 21.5, 2.6], [0, -sign * 38, 0])
    plane(wing, side + '_branch_and_outline', [outward(sign, 1, W), 14.5, 2.6], [W, H], flat(u, 0, W, H))
    const petalLayer = m.bone('color_0_' + side + '_petals', wing.name, [sign * 1, 21.5, 2.6])
    plane(petalLayer, side + '_petals', [outward(sign, 1, W), 14.5, 2.6], [W, H], flat(u, 18, W, H), 1)
    m.animate(wing, 'rotation', wave(16, t => [0, sign * 14 * Math.sin(t * Math.PI * 2), sign * 3 * Math.sin(t * Math.PI * 2 - .6)]))
  }
  return m
}

function fairyWings() {
  const m = new Model('fairy_wings', 'Fairy wings', 'back', 'back', 'body')
  m.channels = [{ label: 'Upper wings', default: '#a9f0dc' }, { label: 'Lower wings', default: '#ffd6e6' }, { label: 'Sparkles', default: '#fff6a8' }]
  const upper = { w: 12, h: 12 }, lower = { w: 11, h: 8 }
  const ellipse = (cx, cy, rx, ry, turn) => (x, y) => {
    const dx = x + .5 - cx, dy = y + .5 - cy, c = Math.cos(turn), s = Math.sin(turn)
    return ((dx * c + dy * s) / rx) ** 2 + ((-dx * s + dy * c) / ry) ** 2 <= 1
  }
  const veins = (rootX, rootY, tips) => { const set = new Set(); for (const [x, y] of tips) line(rootX, rootY, x, y, (a, b) => set.add(a + ',' + b)); return set }
  const wing = (shape, w, h, vein, outline) => {
    const edge = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inside(shape, w, h)(x + dx, y + dy))
    return {
      base: (x, y) => !shape(x, y) ? null : edge(x, y) ? [outline] : vein.has(x + ',' + y) ? ['#ffffff', true] : null,
      fill: (x, y, light) => shape(x, y) && !edge(x, y) && !vein.has(x + ',' + y) ? [light(x, y) ? '#ffffff' : '#d4d4d4'] : null,
    }
  }
  const top = wing(ellipse(6.6, 5.4, 6.4, 4.3, -Math.PI / 4), upper.w, upper.h, veins(1, 10, [[10, 1]]), '#6f5fae')
  const bottom = wing(ellipse(5.6, 3.2, 5.6, 2.9, Math.PI / 9), lower.w, lower.h, veins(1, 1, [[9, 5]]), '#9a5c88')
  m.texture = paintedTexture(put => {
    paintPair(put, top.base, upper.w, upper.h, 0, 14, 24)
    paintPair(put, (x, y) => top.fill(x, y, (a, b) => Math.abs(a - b - 1) <= 3), upper.w, upper.h, 28, 42, 24)
    paintPair(put, bottom.base, lower.w, lower.h, 0, 14, 40)
    paintPair(put, (x, y) => bottom.fill(x, y, (a, b) => b >= 2 && b <= 5), lower.w, lower.h, 28, 42, 40)
    for (const [x, y] of [[56, 24], [57, 24], [56, 25], [57, 25]]) put(x, y, '#ffffff', true)
  })
  const body = m.bone('body', null)
  m.cube(body, 'wing_root', [-.8, 19.4, 2.05], [1.6, 2.6, .6], 'lilac')
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'right' : 'left', u = sign > 0 ? 0 : 14, c = sign > 0 ? 28 : 42
    const topWing = m.bone(side + '_upper_wing', body.name, [sign * .5, 21.2, 2.7], [0, -sign * 24, 0])
    plane(topWing, side + '_upper_outline', [outward(sign, .5, upper.w), 20.2, 2.7], [upper.w, upper.h], flat(u, 24, upper.w, upper.h))
    plane(m.bone('color_0_' + side + '_upper', topWing.name, [sign * .5, 21.2, 2.7]), side + '_upper_fill', [outward(sign, .5, upper.w), 20.2, 2.7], [upper.w, upper.h], flat(c, 24, upper.w, upper.h), 1)
    const bottomWing = m.bone(side + '_lower_wing', body.name, [sign * .5, 20.6, 2.7], [0, -sign * 20, sign * 10])
    plane(bottomWing, side + '_lower_outline', [outward(sign, .5, lower.w), 13, 2.7], [lower.w, lower.h], flat(u, 40, lower.w, lower.h))
    plane(m.bone('color_1_' + side + '_lower', bottomWing.name, [sign * .5, 20.6, 2.7]), side + '_lower_fill', [outward(sign, .5, lower.w), 13, 2.7], [lower.w, lower.h], flat(c, 40, lower.w, lower.h), 1)
    m.animate(topWing, 'rotation', wave(32, t => [0, sign * 22 * Math.sin(t * 8 * Math.PI * 2), 0]))
    m.animate(bottomWing, 'rotation', wave(32, t => [0, sign * 18 * Math.sin((t * 8 - .15) * Math.PI * 2), 0]))
    // Sparkles are small planes in the model: they pop in, drift down while turning and shrink away.
    for (let i = 0; i < 3; i++) {
      const x = sign * (5 + i * 2.6), y = 26 - i * 3, id = 'color_2_' + side + '_sparkle_' + (i + 1)
      const sparkle = m.bone(id, body.name, [x, y, 3.6])
      plane(sparkle, id + '_plane', [x - 1, y - 1, 3.6], [2, 2], flat(56, 24, 2, 2))
      const phase = (t, k) => (t + k / 3 + (sign > 0 ? 0 : .5)) % 1
      m.animate(sparkle, 'position', wave(24, t => { const q = phase(t, i); return [sign * q * 1.5, -q * 9, q * 1.2] }))
      m.animate(sparkle, 'rotation', wave(24, t => [0, 0, phase(t, i) * 180 * sign]))
      m.animate(sparkle, 'scale', wave(24, t => { const q = phase(t, i), k = q < .08 ? q / .08 : q > .75 ? (1 - q) / .25 : 1; return [k, k, k] }))
    }
  }
  return m
}

function boxUv([u, v], [w, h, d]) { return { north: { uv: [u + d, v + d], uv_size: [w, h] }, east: { uv: [u, v + d], uv_size: [d, h] }, south: { uv: [u + d + w + d, v + d], uv_size: [w, h] }, west: { uv: [u + d + w, v + d], uv_size: [d, h] }, up: { uv: [u + d, v], uv_size: [w, d] }, down: { uv: [u + d + w, v + d], uv_size: [w, -d] } } }
function reference(width) {
  const ref = { name: 'ref_MakotoPD_DO_NOT_EXPORT', pivot: [0, 24, 0], cubes: [] }
  for (const [name, origin, size, uv] of [
    ['head', [-4, 24, -4], [8, 8, 8], [0, 0]], ['body', [-4, 12, -2], [8, 12, 4], [16, 16]],
    ['right_arm', [-4 - width, 12, -2], [width, 12, 4], [40, 16]], ['left_arm', [4, 12, -2], [width, 12, 4], [32, 48]],
    ['right_leg', [-4, 0, -2], [4, 12, 4], [0, 16]], ['left_leg', [0, 0, -2], [4, 12, 4], [16, 48]],
  ]) { const mapped = boxUv(uv, size); for (const face of Object.values(mapped)) face.uv[0] += 64; ref.cubes.push({ name: 'ref_' + name, origin, size, uv: mapped }) }
  return ref
}
function project(m, width = 3) {
  const all = [...m.bones, reference(width)], byName = new Map(), elements = []
  const mirror = ([x, y, z]) => [-x, y, z], rotation = ([x, y, z]) => [-x, -y, z]
  for (const bone of all) {
    const isRef = bone.name.startsWith('ref_'), group = { name: bone.name, uuid: uuid(m.id + width + bone.name), origin: mirror(bone.pivot), rotation: rotation(bone.rotation || [0, 0, 0]), export: !isRef, visibility: true, isOpen: !isRef, children: [] }
    byName.set(bone.name, group)
    for (const [index, cube] of bone.cubes.entries()) {
      const id = uuid(m.id + width + bone.name + ':' + index), [x, y, z] = cube.origin, [w, h, d] = cube.size
      const f = Object.fromEntries(sides.map(side => { const face = cube.uv[side]; let uv = face ? [...face.uv, face.uv[0] + face.uv_size[0], face.uv[1] + face.uv_size[1]] : [0, 0, 0, 0]; if (side === 'up' || side === 'down') uv = [uv[2], uv[3], uv[0], uv[1]]; return [side, { uv, texture: face ? 0 : null }] }))
      elements.push({ type: 'cube', name: cube.name, uuid: id, from: [-x - w, y, z], to: [-x, y + h, z + d], origin: mirror(cube.pivot || bone.pivot), rotation: rotation(cube.rotation || [0, 0, 0]), box_uv: false, autouv: 0, color: isRef ? 0 : 4, export: !isRef, visibility: true, faces: f })
      group.children.push(id)
    }
  }
  const outliner = []
  for (const bone of all) { const group = byName.get(bone.name); if (bone.parent) byName.get(bone.parent).children.push(group); else outliner.push(group) }
  const animators = {}
  for (const [name, channels] of Object.entries(m.tracks)) {
    const keyframes = []
    for (const [channel, times] of Object.entries(channels)) for (const [time, value] of Object.entries(times)) keyframes.push({ channel, data_points: [{ x: String(value[0]), y: String(value[1]), z: String(value[2]) }], time: Number(time), interpolation: 'linear', uuid: uuid(m.id + width + name + channel + time) })
    animators[byName.get(name).uuid] = { name, type: 'bone', keyframes }
  }
  return { meta: { format_version: '4.10', model_format: 'bedrock', box_uv: false }, name: m.title, model_identifier: 'spectra.' + m.id, visible_box: [6, 5, 1.25], resolution: { width: 128, height: 128 }, elements, outliner, textures: [{ name: 'texture.png', uuid: uuid('atlas'), id: '0', mode: 'bitmap', source: 'data:image/png;base64,' + (m.texture?.png ?? atlasPng).toString('base64'), internal: true, width: 128, height: 128, uv_width: 128, uv_height: 128, visible: true, saved: true }], animations: Object.keys(animators).length ? [{ uuid: uuid(m.id + width + 'idle'), name: `animation.spectra.${m.id}.idle`, loop: 'loop', override: false, length: m.length, snapping: 24, animators }] : [] }
}
function emitter(id, intense) {
  return { format_version: '1.10.0', particle_effect: { description: { identifier: 'spectra:' + id, basic_render_parameters: { material: 'particles_blend', texture: 'particle' } }, components: {
    'minecraft:emitter_local_space': { position: true, rotation: true },
    'minecraft:emitter_lifetime_looping': { active_time: 4, sleep_time: 0 },
    'minecraft:emitter_rate_steady': { spawn_rate: intense ? 32 : 20, max_particles: 64 },
    'minecraft:emitter_shape_sphere': { offset: [0, intense ? 1.25 : 1.05, 0], radius: intense ? 1.75 : 1.25, surface_only: true, direction: 'inwards' },
    'minecraft:particle_lifetime_expression': { max_lifetime: intense ? 1.05 : 1.1 },
    'minecraft:particle_initial_speed': intense ? 1.55 : 1,
    'minecraft:particle_motion_dynamic': { linear_acceleration: [0, 0, 0], linear_drag_coefficient: 0 },
    'minecraft:particle_initial_spin': { rotation: 'variable.particle_random_4 * 70 - 35', rotation_rate: intense ? 18 : 0 },
    'minecraft:particle_appearance_billboard': { size: [intense ? '0.105 * math.sin(180 * variable.particle_age / variable.particle_lifetime)' : '0.075 * math.sin(180 * variable.particle_age / variable.particle_lifetime)', intense ? '0.105 * math.sin(180 * variable.particle_age / variable.particle_lifetime)' : '0.075 * math.sin(180 * variable.particle_age / variable.particle_lifetime)'], facing_camera_mode: 'rotate_xyz', uv: { texture_width: 16, texture_height: 16, uv: [0, 0], uv_size: [16, 16] } },
    'minecraft:particle_appearance_tinting': { color: intense ? [.6, .82, 1, 'math.sin(180 * variable.particle_age / variable.particle_lifetime)'] : [1, 1, .92, 'math.sin(180 * variable.particle_age / variable.particle_lifetime)'] },
  } } }
}
async function writeJson(path, data) { await writeFile(path, JSON.stringify(data, null, 2) + '\n') }
const models = [minerHelmet(), devilHorns(), katana(), wings(), bracelet(), enchantedArm(), enchant('enchant_pull'), enchant('arcane_convergence', true), clockworkWings(), squareHalo(), lanternFamiliar(), demonWings(), fairyWings(), blossomWings()]
async function applySavedGeometry(model, classic = false) {
  try {
    const saved = JSON.parse(await readFile(resolve(root, 'creator-examples/source-overrides', model.id, classic ? 'classic.geometry.json' : 'geometry.json'), 'utf8'))
    model.bones = saved['minecraft:geometry'][0].bones.map(bone => ({ ...bone, cubes: bone.cubes || [] }))
  } catch (error) { if (error.code !== 'ENOENT') throw error }
  if (!classic) try {
    const saved = JSON.parse(await readFile(resolve(root, 'creator-examples/source-overrides', model.id, 'animations.json'), 'utf8'))
    const clip = Object.values(saved.animations)[0]
    model.tracks = clip.bones; model.length = clip.animation_length
  } catch (error) { if (error.code !== 'ENOENT') throw error }
}
for (const m of models) if (m.texture) m.texture = await m.texture
const manifest = { version: 1, defaultPlayer: 'MakotoPD', textureSize: [128, 128], models: [] }
await mkdir(output, { recursive: true })
for (const m of models) {
  await applySavedGeometry(m)
  const directory = resolve(output, m.id), exportDirectory = resolve(directory, 'export')
  await mkdir(exportDirectory, { recursive: true })
  await writeJson(resolve(directory, m.id + '.bbmodel'), project(m))
  await writeJson(resolve(exportDirectory, 'geometry.json'), m.geometry())
  await writeJson(resolve(exportDirectory, 'animations.json'), m.animation())
  if (m.channels) await writeJson(resolve(exportDirectory, 'channels.json'), m.channels)
  await writeFile(resolve(exportDirectory, 'texture.png'), m.texture?.png ?? atlasPng)
  await writeFile(resolve(exportDirectory, 'emissive.png'), m.texture?.emissive ?? emissivePng)
  const variants = []
  if (m.category === 'arms') {
    const classic = m.id === 'crystal_bracelet' ? bracelet(4) : enchantedArm(4)
    await applySavedGeometry(classic, true)
    const variant = resolve(directory, 'classic'); await mkdir(variant, { recursive: true })
    await writeJson(resolve(variant, m.id + '-classic.bbmodel'), project(classic, 4))
    await writeJson(resolve(variant, 'geometry.json'), classic.geometry())
    variants.push('classic')
  }
  if (m.category === 'particles') {
    const native = resolve(directory, 'particle'); await mkdir(native, { recursive: true })
    await writeJson(resolve(native, 'particle.json'), emitter(m.id, m.id === 'arcane_convergence'))
    const data = Buffer.alloc(16 * 16 * 4), glyph = glyphs[m.id === 'enchant_pull' ? 0 : 3]
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (glyph[y][x] === '1') for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) data.set([255, 255, 255, 255], ((y * 2 + 3 + dy) * 16 + x * 2 + 3 + dx) * 4)
    await writeFile(resolve(native, 'particle.png'), await sharp(data, { raw: { width: 16, height: 16, channels: 4 } }).png().toBuffer())
  }
  const entry = { id: m.id, title: m.title, category: m.category, websiteSlot: m.slot, attachment: m.attachment, cubes: m.bones.reduce((n, b) => n + b.cubes.length, 0), bones: m.bones.length, animationLength: m.length, variants, ...(m.category === 'particles' ? { note: 'The bbmodel teaches animated rune planes. The particle folder is a separate billboard emitter, not a Blockbench export.' } : {}) }
  manifest.models.push(entry)
}
await writeJson(resolve(output, 'manifest.json'), manifest)
await writeFile(resolve(output, 'palette.json'), JSON.stringify(Object.fromEntries(colorNames.map(name => [name, { color: palette[name], ...colorUv(name), emissive: glowing.has(name) }])), null, 2) + '\n')
console.log(`Created ${models.length} editable projects plus two Classic-arm variants in ${output}`)
await import('./prepare-cosmetic-channels.mjs')
