import {readFile,writeFile,mkdir} from 'node:fs/promises'
import sharp from 'sharp'

const root=new URL('../',import.meta.url),source=new URL('assets/wisp/',import.meta.url),output=new URL('server/assets/cosmetics/wisp/',root)
const geometry=JSON.parse(await readFile(new URL('original-geometry.json',source),'utf8'))
geometry['minecraft:geometry'][0].bones=geometry['minecraft:geometry'][0].bones.flatMap(bone=>[
  {...bone,cubes:[]},
  {name:'color_0_'+bone.name,parent:bone.name,pivot:bone.pivot,cubes:bone.cubes},
])
await mkdir(output,{recursive:true})
await writeFile(new URL('geometry.json',output),JSON.stringify(geometry,null,2)+'\n')
await writeFile(new URL('channels.json',output),JSON.stringify([{label:'Color',default:'#89dfe6'}],null,2)+'\n')
for(const name of['texture.png','emissive.png']){
  const {data,info}=await sharp(await readFile(new URL('original-'+name,source))).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  for(let at=0;at<data.length;at+=4){
    const value=Math.max(data[at],data[at+1],data[at+2])
    data[at]=data[at+1]=data[at+2]=value
  }
  await writeFile(new URL(name,output),await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).png().toBuffer())
}
console.log('Prepared grayscale Wisp textures and tint channel; animation bones remain unchanged.')
