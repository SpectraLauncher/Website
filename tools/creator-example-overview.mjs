import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../creator-examples/blockbench')
const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'))
// The first eight keep their two-per-row category layout; later models follow in order.
const order = [0, 2, 4, 6, 1, 3, 5, 7, ...manifest.models.slice(8).map((_, i) => i + 8)]
const layers = []
for (const [index, itemIndex] of order.entries()) {
  const item = manifest.models[itemIndex], x = index % 4 * 360, y = Math.floor(index / 4) * 410
  const image = await sharp(resolve(root, item.id, 'preview.png')).resize({ width: 328, height: 320, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  layers.push({ input: image, left: x + 16, top: y + 28 })
  const label = `<svg width="360" height="410"><text x="24" y="365" fill="#edf2f2" font-size="20" font-family="Arial">${item.title}</text><text x="24" y="391" fill="#a9b5c3" font-size="14" font-family="Arial">${item.category} · ${item.cubes} cubes</text></svg>`
  layers.push({ input: Buffer.from(label), left: x, top: y })
}
await sharp({ create: { width: 1440, height: Math.ceil(order.length / 4) * 410, channels: 4, background: '#20262f' } }).composite(layers).png().toFile(resolve(root, 'PREVIEW.png'))
console.log(`Created the ${order.length}-model overview`)

const wings = []
for (const [index, id] of ['demon_wings', 'fairy_wings', 'blossom_wings'].entries()) {
  const item = manifest.models.find(model => model.id === id)
  const image = await sharp(resolve(root, id, 'preview.png')).resize({ width: 420, height: 420, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  wings.push({ input: image, left: index * 440 + 10, top: 10 })
  wings.push({ input: Buffer.from(`<svg width="440" height="50"><text x="220" y="28" text-anchor="middle" fill="#edf2f2" font-size="20" font-family="Arial">${item.title}</text></svg>`), left: index * 440, top: 430 })
}
await sharp({ create: { width: 1320, height: 480, channels: 4, background: '#20262f' } }).composite(wings).png().toFile(resolve(root, 'REFERENCE-WINGS.png'))
