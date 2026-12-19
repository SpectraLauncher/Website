import {readFile,mkdir} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import sharp from 'sharp'

const require=createRequire(resolve('package.json'))
const{createJiti}=createRequire(require.resolve('nuxt/package.json'))('jiti')
const jiti=createJiti(import.meta.url,{fsCache:false,tryNative:false})
const{catalogPose,decorationRenderFaces,trimCatalogRender}=await jiti.import(resolve('app/lib/decorations/catalogRender.ts'))
const{renderSkin}=await jiti.import(resolve('app/utils/mc/skinRender.ts'))
const{decorationHiddenParts}=await jiti.import(resolve('shared/utils/decoration-visibility.ts'))
const manifest=JSON.parse(await readFile('creator-examples/blockbench/manifest.json','utf8'))
const animated=process.argv.includes('--idle'),ears=process.argv.includes('--ears'),face=process.argv.includes('--face'),headEffects=process.argv.includes('--head-effects'),slot=headEffects?'head':face?'face':ears?'ears':'headpet',ids=process.argv.slice(2).filter(arg=>!['--idle','--ears','--face','--head-effects'].includes(arg))
const items=manifest.models.filter(item=>item.websiteSlot===slot&&!item.draft&&(!headEffects||item.original)&&(!ids.length||ids.includes(item.id)))
if(!items.length||ids.some(id=>!items.some(item=>item.id===id)))throw new Error('Pass ready '+slot+' IDs from the creator manifest')
const texture=async file=>{const{data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});return{data:new Uint8ClampedArray(data),width:info.width,height:info.height}}
const skin=await texture('public/skins/makotopd-c99628852983.png'),layers=[],width=280,height=360,columns=Math.min(4,items.length)
for(const[i,item]of items.entries()){
  const root=resolve('creator-examples/blockbench',item.id,'export'),files={}
  for(const name of['geometry.json','animations.json','channels.json'])try{files[name]=JSON.parse(await readFile(resolve(root,name),'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}
  const source={slot,model:'slim',files,textures:{'texture.png':await texture(resolve(root,'texture.png')),'emissive.png':await texture(resolve(root,'emissive.png'))}}
  const hiddenParts=decorationHiddenParts(files['geometry.json']),crop=headEffects?'full':'head'
  const p=catalogPose(slot),pose={...p,camera:{...p.camera,yaw:25,pitch:9}}
  const render=trimCatalogRender(renderSkin({skin,pose,model:'slim',size:600,crop,hiddenParts,light:'studio',groundShadow:false,margin:.84,faces:decorationRenderFaces(source,pose)}))
  const png=await sharp(Buffer.from(render.data),{raw:{width:render.width,height:render.height,channels:4}}).resize(252,290,{fit:'contain',background:'#00000000'}).png().toBuffer()
  const left=i%columns*width,top=Math.floor(i/columns)*height
  layers.push({input:png,left:left+14,top:top+10})
  layers.push({input:Buffer.from(`<svg width="280" height="50"><text x="14" y="20" fill="#e6edf2" font-family="Arial" font-size="14">${item.title}</text><text x="14" y="41" fill="#a8b1bf" font-family="Arial" font-size="12">${item.cubes} elements</text></svg>`),left,top:top+302})
  if(animated){
    const count=Math.round(item.animationLength*20),size=256
    const accessory=ears||face,lower=headEffects?[-9,0,-6]:accessory?[-4.25,24,-4.25]:[-6,24,-6],upper=headEffects?[9,32.25,6]:accessory?[4.25,32.25,4.25]:[6,42,6]
    if(accessory){
      for(let n=0;n<count;n++)for(const face of decorationRenderFaces({...source,time:n/20},pose))for(const point of face.corners)for(let axis=0;axis<3;axis++){
        lower[axis]=Math.min(lower[axis],point[axis]-.25);upper[axis]=Math.max(upper[axis],point[axis]+.25)
      }
    }
    const empty={width:1,height:1,data:new Uint8ClampedArray(4)},uvs=[[0,0],[1,0],[0,1],[1,1]]
    const frame=[
      [[lower[0],lower[1],lower[2]],[upper[0],lower[1],lower[2]],[lower[0],upper[1],lower[2]],[upper[0],upper[1],lower[2]]],
      [[lower[0],lower[1],upper[2]],[upper[0],lower[1],upper[2]],[lower[0],upper[1],upper[2]],[upper[0],upper[1],upper[2]]],
    ].map(corners=>({corners,uvs,texture:empty,unlit:true,castsShadow:false}))
    const frames=[]
    for(let n=0;n<count;n++){
      const picture=renderSkin({skin,pose,model:'slim',size,crop,hiddenParts,light:'studio',groundShadow:false,margin:.88,faces:[...decorationRenderFaces({...source,time:n/20},pose),...frame]})
      frames.push(Buffer.from(picture.data))
    }
    const path=resolve(root,'../animation.gif')
    await sharp(Buffer.concat(frames),{raw:{width:size,height:size*count,channels:4,pageHeight:size}}).gif({loop:0,delay:Array(count).fill(50)}).toFile(path)
    const metadata=await sharp(path,{animated:true}).metadata()
    if(metadata.delay.reduce((sum,time)=>sum+time,0)!==item.animationLength*1000)throw new Error('Incorrect GIF timing: '+item.id)
    console.log(path)
  }
}
const path=resolve('creator-examples/original-previews/'+(headEffects?'head-effects':face?'face':ears?'ears':'head-pets')+'-closeup.png')
await mkdir(resolve('creator-examples/original-previews'),{recursive:true})
await sharp({create:{width:columns*width,height:Math.ceil(items.length/columns)*height,channels:4,background:'#202630'}}).composite(layers).png().toFile(path)
console.log(path)
