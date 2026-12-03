import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const [folder] = process.argv.slice(2)
if (!folder) throw new Error('Pass the folder containing the supplied cape textures')
const examples = [
  { id: 'spectra_cape', title: 'Spectra cape', summary: 'The Spectra emblem on a dark patterned cape.', custom: false, presets: [['spectra', 'Spectra', 'spectra-cloak.png']] },
  { id: 'custom_cape', title: 'Custom cape', summary: 'Choose a cape design or crop your own HD image to make it yours.', custom: true, presets: [
    ['forest', 'Forest', '458d8c61fabbd066da0c112416d15201.png'], ['ender', 'Ender', '5064684a769e82814e8f62091335b2d8.png'],
    ['ember', 'Ember', '63bf89792c205772ff0afbd204198be6.png'], ['sunflower', 'Sunflower', 'c78698226525365e4501fa5f33abd01e.png'],
    ['creeper', 'Creeper', 'dc26336bde20b07005ef3d668f216e27.png'], ['moon', 'Moon', 'ed9c8ce7c7bb6312e18dc172ca985ec0.png'],
    ['adventure', 'Adventure', 'fae278f51848b74716fe333f19e0b963.png'],
  ] },
]
for (const example of examples) {
  const directory = resolve('creator-examples/capes', example.id)
  await mkdir(directory, { recursive: true })
  const presets = []
  for (const [id, label, name] of example.presets) presets.push({ id, label, texture: (await readFile(resolve(folder, name))).toString('base64') })
  await writeFile(resolve(directory, 'cape.json'), JSON.stringify({ custom: example.custom, presets }, null, 2) + '\n')
  await writeFile(resolve(directory, 'texture.png'), Buffer.from(presets[0].texture, 'base64'))
}
await writeFile('creator-examples/capes/manifest.json', JSON.stringify(examples.map(({ presets, custom, ...example }) => ({ ...example, slot: 'cloak', files: ['cape.json', 'texture.png'] })), null, 2) + '\n')
console.log('Prepared Spectra cape and seven custom-cape presets without changing the source images')
