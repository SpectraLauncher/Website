import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import sharp from 'sharp'

const require=createRequire(resolve('package.json'))
const {createJiti}=createRequire(require.resolve('nuxt/package.json'))('jiti')
const jiti=createJiti(import.meta.url,{fsCache:false,tryNative:false})
const {catalogPose,decorationRenderFaces,trimCatalogRender}=await jiti.import(resolve('app/lib/decorations/catalogRender.ts'))
const {renderSkin}=await jiti.import(resolve('app/utils/mc/skinRender.ts'))
const {decorationHiddenParts}=await jiti.import(resolve('shared/utils/decoration-visibility.ts'))
const manifest=JSON.parse(await readFile('creator-examples/blockbench/manifest.json','utf8'))
const item=manifest.models.find(item=>item.id===process.argv[2])
if(!item||item.category==='particles')throw new Error('Pass a model ID from the creator manifest')
const root=resolve('creator-examples/blockbench',item.id)
const headOnly=process.argv.includes('--head')
const json=async name=>JSON.parse(await readFile(resolve(root,'export',name),'utf8'))
const texture=async file=>{const{data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});return{data:new Uint8ClampedArray(data),width:info.width,height:info.height}}
const files={'geometry.json':await json('geometry.json'),'animations.json':await json('animations.json')}
for(const name of['channels.json','variants.json'])try{files[name]=await json(name)}catch(error){if(error.code!=='ENOENT')throw error}
const source={slot:item.websiteSlot,model:'slim',files,textures:{'texture.png':await texture(resolve(root,'export/texture.png')),'emissive.png':await texture(resolve(root,'export/emissive.png'))}}
const skin=await texture('public/skins/makotopd-c99628852983.png'),layers=[]
for(const[i,[label,yaw]]of[['Back',180],['Three-quarter',210],['Side',270],['Front',0]].entries()){
  const p=catalogPose(source.slot),pose={...p,camera:{...p.camera,yaw,pitch:7}}
  const image=trimCatalogRender(renderSkin({skin,pose,model:'slim',size:600,crop:headOnly?'head':'full',hiddenParts:decorationHiddenParts(files['geometry.json']),light:'studio',groundShadow:!headOnly,shadowLength:.18,margin:.84,faces:decorationRenderFaces(source,pose)}))
  const png=await sharp(Buffer.from(image.data),{raw:{width:image.width,height:image.height,channels:4}}).resize(288,384,{fit:'contain',background:'#00000000'}).png().toBuffer()
  layers.push({input:png,left:i*300+6,top:14})
  layers.push({input:Buffer.from(`<svg width="300" height="32"><text x="150" y="23" fill="#d5d9de" text-anchor="middle" font-family="Arial" font-size="13">${label}</text></svg>`),left:i*300,top:402})
}
const path=resolve(root,headOnly?'head-turnaround.png':'turnaround.png')
await sharp({create:{width:1200,height:440,channels:4,background:'#202630'}}).composite(layers).png().toFile(path)
console.log(path)
