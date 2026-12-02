import { readFile, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { projectFromExport } from './lib/blockbench-project.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../creator-examples/blockbench')
const readJson = async path => JSON.parse(await readFile(path, 'utf8'))
const writeJson = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n')
const existsJson = path => readJson(path).catch(error => { if (error.code === 'ENOENT') return null; throw error })
const c = (label, color, materials) => ({ label, default: color, materials })
const specifications = {
  miner_helmet: [c('Helmet', '#ffcf60', ['gold', 'goldLight', 'goldDark']), c('Lamp', '#fff2a1', ['warmGlow'])],
  devil_horns: [c('Horns', '#e84955', ['red', 'redLight', 'redDark']), c('Tips', '#ffccac', ['horn'])],
  back_katana: [c('Sheath', '#314865', ['navy']), c('Wrap & accents', '#287f90', ['teal']), c('Fittings', '#ffcf60', ['gold', 'goldDark', 'goldLight'])],
  skyfeather_wings: [c('Feathers', '#eaf2ee', ['white', 'silver']), c('Tips', '#a1ffff', ['cyan', 'cyanGlow'])],
  crystal_bracelet: [c('Band', '#e6ae3b', ['gold', 'goldDark', 'goldLight']), c('Crystal', '#a1ffff', ['cyanGlow'])],
  enchanted_arm: [c('Runes', '#daf6ff', null)],
  enchant_pull: [c('Runes', '#ffffeb', null)],
  arcane_convergence: [c('Runes', '#99d1ff', null)],
  clockwork_wings: [c('Frame', '#c9973f', ['brass', 'brassDark']), c('Blades', '#c4d6db', ['steel', 'silver']), c('Light', '#a1ffff', ['cyanGlow'])],
  square_halo: [c('Halo', '#fff2a1', ['warmGlow'])],
  lantern_familiar: [c('Paper', '#c8323c', ['lantern']), c('Light', '#ffb347', ['emberGlow']), c('Frame', '#c9973f', ['brass', 'brassDark'])],
  demon_wings: [c('Membranes', '#e84955', ['red', 'redDark', 'redLight']), c('Frame', '#2b1c24', ['boneDark']), c('Claws', '#ffccac', ['horn'])],
}
const palette = await readJson(resolve(root, 'palette.json'))
const material = cube => {
  const face = Object.values(cube.uv)[0]
  return Object.entries(palette).find(([, value]) => value.uv.every((n, i) => n === face.uv[i]))?.[0]
}
const decode = bytes => sharp(bytes).ensureAlpha().raw().toBuffer()
const encode = data => sharp(data, { raw: { width: 128, height: 128, channels: 4 } }).png().toBuffer()

async function prepare(geometry, picture, light, channels) {
  const source = await decode(picture), glowSource = await decode(light), data = Buffer.from(source), glow = Buffer.from(glowSource)
  const bones = geometry['minecraft:geometry'][0].bones, patches = new Map(), assigned = new Map(), maximum = channels.map(() => 1)
  for (const bone of bones) for (const cube of bone.cubes || []) {
    const channel = channels.findIndex(entry => entry.materials === null || entry.materials.includes(material(cube)))
    if (channel < 0) continue
    assigned.set(cube, channel)
    for (const face of Object.values(cube.uv)) {
      const x = Math.floor(Math.min(face.uv[0], face.uv[0] + face.uv_size[0])), y = Math.floor(Math.min(face.uv[1], face.uv[1] + face.uv_size[1]))
      const w = Math.ceil(Math.abs(face.uv_size[0])), h = Math.ceil(Math.abs(face.uv_size[1])), key = [channel, x, y, w, h].join(':')
      if (w > 8 || h > 8) throw new Error('Prepare a separate atlas for painted regions larger than 8px')
      if (!patches.has(key)) {
        const index = patches.size
        if (index >= 64) throw new Error('The neutral atlas area is full')
        patches.set(key, { channel, x, y, w, h, targetX: 64 + index % 8 * 8, targetY: 64 + Math.floor(index / 8) * 8 })
        for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
          const at = ((y + dy) * 128 + x + dx) * 4
          if (source[at + 3]) maximum[channel] = Math.max(maximum[channel], ...source.subarray(at, at + 3))
        }
      }
      const patch = patches.get(key)
      face.uv = [patch.targetX + face.uv[0] - x, patch.targetY + face.uv[1] - y]
    }
  }
  for (const patch of patches.values()) for (let dy = 0; dy < patch.h; dy++) for (let dx = 0; dx < patch.w; dx++) {
    const from = ((patch.y + dy) * 128 + patch.x + dx) * 4, to = ((patch.targetY + dy) * 128 + patch.targetX + dx) * 4
    for (const [target, original] of [[data, source], [glow, glowSource]]) {
      const value = Math.min(255, Math.round(Math.max(...original.subarray(from, from + 3)) * 255 / maximum[patch.channel]))
      target.set([value, value, value, original[from + 3]], to)
    }
  }
  const prepared = []
  for (const bone of bones) {
    const groups = new Map()
    for (const cube of bone.cubes || []) {
      const channel = assigned.get(cube)
      if (channel === undefined) continue
      if (cube.size[2] <= .03 && cube.uv.south && cube.uv.north) {
        cube.origin[2] += cube.size[2] / 2; cube.size[2] = 0
        cube.uv = { south: cube.uv.south }
      }
      if (!groups.has(channel)) groups.set(channel, [])
      groups.get(channel).push(cube)
    }
    bone.cubes = (bone.cubes || []).filter(cube => !assigned.has(cube))
    prepared.push(bone)
    for (const [channel, cubes] of groups) prepared.push({ name: `color_${channel}_${bone.name}`, parent: bone.name, pivot: [...(bone.pivot || [0, 24, 0])], cubes })
  }
  if (prepared.length > 64) throw new Error('Prepared model exceeds 64 bones')
  geometry['minecraft:geometry'][0].bones = prepared
  return { geometry, texture: await encode(data), emissive: await encode(glow) }
}

const manifest = await readJson(resolve(root, 'manifest.json'))
for (const item of manifest.models) {
  const directory = resolve(root, item.id), output = resolve(directory, 'export')
  let geometry = await readJson(resolve(output, 'geometry.json')), texture = await readFile(resolve(output, 'texture.png')), emissive = await readFile(resolve(output, 'emissive.png'))
  const animation = await readJson(resolve(output, 'animations.json'))
  let channels = await existsJson(resolve(output, 'channels.json'))
  const specification = specifications[item.id]
  let classic = item.category === 'arms' ? await readJson(resolve(directory, 'classic/geometry.json')) : null
  if (specification && !geometry['minecraft:geometry'][0].bones.some(bone => /^color_[0-3](?:_|$)/.test(bone.name))) {
    if (classic) classic = (await prepare(classic, texture, emissive, specification)).geometry
    const result = await prepare(geometry, texture, emissive, specification)
    geometry = result.geometry; texture = result.texture; emissive = result.emissive
    channels = specification.map(({ label, default: color }) => ({ label, default: color }))
    await writeJson(resolve(output, 'geometry.json'), geometry)
    await writeFile(resolve(output, 'texture.png'), texture)
    await writeFile(resolve(output, 'emissive.png'), emissive)
    await writeJson(resolve(output, 'channels.json'), channels)
  }
  const projectPath = resolve(directory, item.id + '.bbmodel')
  await writeJson(projectPath, projectFromExport(item.id, geometry, animation, texture, await readJson(projectPath)))
  if (classic) {
    await writeJson(resolve(directory, 'classic/geometry.json'), classic)
    const classicProject = resolve(directory, 'classic', item.id + '-classic.bbmodel')
    await writeJson(classicProject, projectFromExport(item.id + '-classic', classic, animation, texture, await readJson(classicProject)))
  }
  if (item.category === 'arms') item.websiteSlot = 'arms'
  item.cubes = geometry['minecraft:geometry'][0].bones.reduce((n, bone) => n + (bone.cubes?.length || 0), 0)
  item.bones = geometry['minecraft:geometry'][0].bones.length
  item.channels = channels || []
  console.log(item.id, item.bones + ' bones', item.channels.length + ' color channels')
}
await writeJson(resolve(root, 'manifest.json'), manifest)
