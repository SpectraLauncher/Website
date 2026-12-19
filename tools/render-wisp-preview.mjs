import {readFile,mkdir} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import sharp from 'sharp'

const require=createRequire(resolve('package.json'))
const{createJiti}=createRequire(require.resolve('nuxt/package.json'))('jiti')
const jiti=createJiti(import.meta.url,{fsCache:false,tryNative:false})
const{renderCatalogDecoration,trimCatalogRender}=await jiti.import(resolve('app/lib/decorations/catalogRender.ts'))
const texture=async file=>{const{data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});return{data:new Uint8ClampedArray(data),width:info.width,height:info.height}}
const directory='server/assets/cosmetics/wisp/',files={}
for(const name of['geometry.json','animations.json','channels.json'])files[name]=JSON.parse(await readFile(directory+name,'utf8'))
const skin=await texture('public/skins/makotopd-c99628852983.png'),textures={'texture.png':await texture(directory+'texture.png'),'emissive.png':await texture(directory+'emissive.png')},layers=[]
for(const[i,[title,color]]of[['Default','#89dfe6'],['Rose','#ed8ab8'],['Lime','#a1db64'],['White','#ffffff']].entries()){
  const picture=trimCatalogRender(renderCatalogDecoration(skin,{slot:'companion',model:'slim',files,textures,tints:[color]},600))
  const png=await sharp(Buffer.from(picture.data),{raw:{width:picture.width,height:picture.height,channels:4}}).resize(252,290,{fit:'contain',background:'#00000000'}).png().toBuffer()
  layers.push({input:png,left:i*280+14,top:10})
  layers.push({input:Buffer.from(`<svg width="280" height="50"><text x="14" y="23" fill="#e6edf2" font-family="Arial" font-size="14">${title} · ${color}</text></svg>`),left:i*280,top:310})
}
const output=resolve('creator-examples/builtins/wisp');await mkdir(output,{recursive:true})
await sharp({create:{width:1120,height:360,channels:4,background:'#202630'}}).composite(layers).png().toFile(resolve(output,'color-preview.png'))
console.log(resolve(output,'color-preview.png'))
