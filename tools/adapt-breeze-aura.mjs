import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeBreezeExample } from './lib/breeze-aura.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), source = process.argv[2]
if (source) {
  const destination = resolve(root, 'creator-examples/source-overrides/breeze_aura/source')
  await mkdir(destination, { recursive: true })
  for (const [from, to] of [['geo.json', 'geo.json'], ['animation.json', 'animation.txt'], ['949782f3-98a6-46c6-af1e-2b2e143f14.png', 'wind.png']]) await copyFile(resolve(source, from), resolve(destination, to))
}
const entry = await writeBreezeExample(root)
const path = resolve(root, 'creator-examples/blockbench/manifest.json'), manifest = JSON.parse(await readFile(path, 'utf8'))
const index = manifest.models.findIndex(item => item.id === entry.id)
if (index < 0) manifest.models.push(entry)
else manifest.models[index] = entry
await writeFile(path, JSON.stringify(manifest, null, 2) + '\n')
console.log(`Prepared ${entry.title}: ${entry.bones} bones, ${entry.cubes} cubes, 15 wind frames`)
