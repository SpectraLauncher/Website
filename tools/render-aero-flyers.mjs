import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import sharp from 'sharp'

const require = createRequire(resolve('package.json'))
const { createJiti } = createRequire(require.resolve('nuxt/package.json'))('jiti')
const jiti = createJiti(import.meta.url, { fsCache: false, tryNative: false })
const { catalogPose, decorationRenderFaces } = await jiti.import(resolve('app/lib/decorations/catalogRender.ts'))
const { renderSkin } = await jiti.import(resolve('app/utils/mc/skinRender.ts'))
const { decorationHiddenParts } = await jiti.import(resolve('shared/utils/decoration-visibility.ts'))

const decode = async file => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height }
}

const SKINS = {
  mako: { file: 'public/skins/makotopd-c99628852983.png', model: 'slim' },
  krzyhu: { file: 'public/skins/krzyhu__-398309a9d354.png', model: 'slim' },
  bvnny: { file: 'public/skins/bvnny_69-3a8f625f71ef.png', model: 'slim' },
  alex: { file: 'public/skins/alex.png', model: 'slim' },
  steve: { file: 'public/skins/steve.png', model: 'classic' },
}

const FLYERS = {
  lead: { skin: 'mako', items: ['original_mixed_angel_wings', 'original_little_spider'], yaw: 55, pitch: 28 },
  left: { skin: 'krzyhu', items: ['ender_dragon_wings'], yaw: 48, pitch: -10 },
  right: { skin: 'bvnny', items: ['fairy_wings', 'original_baby_chicken'], yaw: 28, pitch: 34 },
  far: { skin: 'alex', items: ['original_mech_wings', 'original_headset'], yaw: 58, pitch: 4 },
  login: { skin: 'mako', items: ['original_valkyrie_wings', 'original_summer_shades'], yaw: 40, pitch: 2 },
}

const LINEUP = {
  krzyhu: { skin: 'krzyhu', items: ['original_kitsune_ears', 'original_fox_tail'], yaw: 34 },
  mako: { skin: 'mako', items: ['original_crown', 'original_valkyrie_wings'], yaw: 18 },
  bvnny: { skin: 'bvnny', items: ['original_cowboy_hat', 'original_baby_fox'], yaw: -30 },
}

const GLIDE = { body: [72, 0, 0], head: [-62, 0, 0], rightArm: [14, 0, -10], leftArm: [14, 0, 10], rightLeg: [6, 0, 3], leftLeg: [-4, 0, -3] }

const manifest = JSON.parse(await readFile('creator-examples/blockbench/manifest.json', 'utf8'))
async function source(id) {
  const item = manifest.models.find(model => model.id === id)
  if (!item) throw new Error(`Unknown decoration ${id}`)
  const root = resolve('creator-examples/blockbench', id, 'export')
  const files = {}
  for (const name of ['geometry.json', 'animations.json', 'channels.json', 'variants.json']) {
    try { files[name] = JSON.parse(await readFile(resolve(root, name), 'utf8')) } catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  const textures = { 'texture.png': await decode(resolve(root, 'texture.png')) }
  try { textures['emissive.png'] = await decode(resolve(root, 'emissive.png')) } catch {}
  return { slot: item.websiteSlot, files, textures }
}

async function render({ skin, items, yaw, pitch }, flying = true) {
  const sources = await Promise.all(items.map(source))
  const base = catalogPose(flying ? 'back' : 'head')
  const pose = flying
    ? { ...base, parts: { ...GLIDE }, camera: { ...base.camera, yaw, pitch, target: [0, 12, -6], distance: 84 } }
    : { ...base, camera: { ...base.camera, yaw, pitch: 8 } }
  const { file, model } = SKINS[skin]
  return renderSkin({
    skin: await decode(file), pose, crop: 'full', model, size: flying ? 900 : 640, light: 'studio', groundShadow: !flying, shadowLength: 0.18, margin: 0.84,
    hiddenParts: sources.flatMap(item => decorationHiddenParts(item.files['geometry.json'])),
    faces: sources.flatMap(item => decorationRenderFaces({ ...item, model }, pose)),
  })
}

function trim(...frames) {
  let left = Infinity, top = Infinity, right = -1, bottom = -1
  for (const frame of frames) for (let y = 0; y < frame.height; y++) for (let x = 0; x < frame.width; x++) {
    if (frame.data[(y * frame.width + x) * 4 + 3] < 2) continue
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

const save = (frame, box, file) => sharp(Buffer.from(frame.data), { raw: { width: frame.width, height: frame.height, channels: 4 } })
  .extract(box).webp({ quality: 84, alphaQuality: 90 }).toFile(resolve('public/img/aero', file))

const names = process.argv.slice(2)
for (const name of names.length ? names : [...Object.keys(FLYERS), 'lineup']) {
  if (name === 'lineup') {
    const frames = await Promise.all(Object.values(LINEUP).map(entry => render(entry, false)))
    const box = trim(...frames)
    await Promise.all(Object.keys(LINEUP).map((id, i) => save(frames[i], box, `lineup-${id}.webp`)))
    console.log('lineup')
    continue
  }
  if (!FLYERS[name]) throw new Error(`Unknown flyer ${name}`)
  const frame = await render(FLYERS[name])
  await save(frame, trim(frame), `fly-${name}.webp`)
  console.log('fly', name)
}
