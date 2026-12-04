import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { collection, originalId } from './lib/original-collection.mjs'

const root=resolve('creator-examples/blockbench'),output=resolve('creator-examples/original-previews')
const manifest=JSON.parse(await readFile(resolve(root,'manifest.json'),'utf8'))
await mkdir(output,{recursive:true})
const escape=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;')
for(const [category,titles] of Object.entries(collection)){
  const width=category==='particles'?224:260,height=330,columns=Math.min(4,titles.length),layers=[]
  for(const [i,title] of titles.entries()){
    const x=i%columns*width,y=Math.floor(i/columns)*height
    const png=await sharp(await readFile(resolve(root,originalId(title),'preview.png'))).resize(width-16,height-48,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer()
    layers.push({input:png,left:x+8,top:y+4})
    const label=manifest.models.find(item=>item.id===originalId(title))?.title??title
    layers.push({input:Buffer.from(`<svg width="${width}" height="38"><text x="12" y="23" fill="#e6edf2" font-family="Arial" font-size="13">${escape(label)}</text></svg>`),left:x,top:y+height-37})
  }
  await sharp({create:{width:columns*width,height:Math.ceil(titles.length/columns)*height,channels:4,background:'#202630'}}).composite(layers).png().toFile(resolve(output,category+'.png'))
}
console.log('Created ten collection overview sheets')
