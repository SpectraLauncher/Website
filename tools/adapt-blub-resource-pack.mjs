import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { BLUB_MOUNTS, convertBlub } from './lib/blub-resource-pack.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const { createJiti } = createRequire(require.resolve('nuxt/package.json'))('jiti')
const jiti = createJiti(import.meta.url, { fsCache: false, tryNative: false })
const { openZip } = await jiti.import(resolve(root, 'server/utils/zip.ts'))
const { compileMolang } = await jiti.import(resolve(root, 'app/lib/decorations/molang.ts'))
const source = resolve(root, 'creator-examples/source-overrides/blub-resource-pack')
await mkdir(source, { recursive: true })
const json = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n')
if (process.argv[2]) {
  const bytes = await readFile(process.argv[2]), zip = openZip(bytes)
  const jem = zip.readJson('assets/minecraft/optifine/cem/cat.jem')
  const texture = zip.read('assets/minecraft/textures/entity/cat/cat_jellie.png')
  if (!jem || !texture) throw new Error('The pack must contain cat.jem and the blue cat_jellie.png texture')
  await json(resolve(source, 'cat.jem'), jem)
  await writeFile(resolve(source, 'texture.png'), texture)
  await json(resolve(source, 'provenance.json'), { archive: 'Dungeons II Blub.zip', sha256: createHash('sha256').update(bytes).digest('hex'), credit: jem.credit, pack: zip.readJson('pack.mcmeta')?.pack?.description, texture: 'assets/minecraft/textures/entity/cat/cat_jellie.png' })
}
const jem = JSON.parse(await readFile(resolve(source, 'cat.jem'), 'utf8'))
const { data, info } = await sharp(resolve(source, 'texture.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
if (info.width !== 64 || info.height !== 32) throw new Error('Expected the original 64×32 Blub texture')
const atlas = Buffer.alloc(128 * 128 * 4)
const skin = await sharp(resolve(root, 'public/skins/makotopd-c99628852983.png')).ensureAlpha().raw().toBuffer()
for (let y = 0; y < 32; y++) data.copy(atlas, y * 128 * 4, y * 64 * 4, (y + 1) * 64 * 4)
for (let y = 0; y < 64; y++) skin.copy(atlas, (y * 128 + 64) * 4, y * 64 * 4, (y + 1) * 64 * 4)
const png = bytes => sharp(bytes, { raw: { width: 128, height: 128, channels: 4 } }).png().toBuffer()
for (const mount of BLUB_MOUNTS) {
  const id = mount[0], directory = resolve(root, 'creator-examples/source-overrides', id)
  const { bones, animations } = convertBlub(jem, mount, compileMolang)
  await mkdir(directory, { recursive: true })
  await json(resolve(directory, 'geometry.json'), { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.spectra.' + id, texture_width: 128, texture_height: 128, visible_bounds_width: 6, visible_bounds_height: 5, visible_bounds_offset: [0, 1.25, 0], spectra_unlit: true }, bones }] })
  await json(resolve(directory, 'animations.json'), { format_version: '1.8.0', animations })
  await writeFile(resolve(directory, 'texture.png'), await png(atlas))
  await writeFile(resolve(directory, 'emissive.png'), await png(Buffer.alloc(atlas.length)))
  console.log(id, bones.length + ' bones, original source texels retained')
}
