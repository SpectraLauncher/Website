import {readFile} from 'node:fs/promises'
import sharp from 'sharp'

async function paintedFire(){
  const directory=new URL('../../creator-examples/source-overrides/original_fire_eyes/',import.meta.url)
  const pixels=await sharp(await readFile(new URL('user-texture.png',directory))).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const glow=await sharp(await readFile(new URL('user-emissive.png',directory))).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  if([pixels,glow].some(image=>image.info.width!==128||image.info.height!==128))throw new Error('Fire-eye source atlases must be 128×128')
  const data=Buffer.from(pixels.data),emissive=Buffer.from(glow.data)
  for(let frame=0;frame<8;frame++)for(let y=0;y<12;y++)for(let x=0;x<16;x++){
    const at=((64+Math.floor(frame/4)*12+y)*128+frame%4*16+x)*4,highlight=at+24*128*4
    const source=pixels.data[highlight+3]?highlight:at,target=pixels.data[source]>=224?highlight:at
    for(const[output,input]of[[data,pixels.data],[emissive,glow.data]]){
      output.fill(0,at,at+4);output.fill(0,highlight,highlight+4)
      if(pixels.data[source+3])output.set(input.subarray(source,source+4),target)
    }
  }
  const png=buffer=>sharp(buffer,{raw:{width:128,height:128,channels:4}}).png().toBuffer()
  return{png:await png(data),emissive:await png(emissive)}
}

export function faceFlames(k){
  const{m,root,group}=k
  m.channels=[{label:'Flames',default:'#ff7b18'},{label:'Core',default:'#ffe092'}]
  m.allowOutline=false;m.draft=false;m.length=1
  m.summary='Two pixel flames rising from the eyes, with eight crisp animation frames and separate emissive flame and core colors.'
  for(let frame=0;frame<8;frame++){
    const active=group('flame_frame_'+frame,root,[0,26.5,-4.66]),on=[1,1,1],off=[0,0,0],scale={0:frame===0?on:off}
    if(frame>0)scale[frame/8]={pre:off,post:on}
    scale[(frame+1)/8]={pre:on,post:off};scale[1]=frame===0?{pre:off,post:on}:frame===7?{pre:on,post:off}:off
    m.tracks[active.name]={scale}
    for(const channel of[0,1]){
      const layer=group('color_'+channel+'_flame_'+frame,active,[0,26.5,-4.66])
      layer.cubes.push({name:'flame_plane_'+frame+'_'+channel,origin:[-4,25.5,-4.66],size:[8,6,0],uv:{north:{uv:[frame%4*16,64+Math.floor(frame/4)*12+channel*24],uv_size:[16,12]}}})
    }
  }
  m.texture=paintedFire()
  return m
}
