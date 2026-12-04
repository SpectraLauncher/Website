import {readFileSync} from 'node:fs'
import sharp from 'sharp'

const root=new URL('../../creator-examples/source-overrides/original_baby_chicken/',import.meta.url)
const source=JSON.parse(readFileSync(new URL('vanilla-model.json',root),'utf8'))

function unfolded([u,v],[w,h,d]){
  const face=(x,y,a,b)=>({uv:[x,y+64],uv_size:[a,b]})
  const all={
    up:face(u+d,v,w,d),down:face(u+d+w,v+d,w,-d),
    east:face(u,v+d,d,h),north:face(u+d,v+d,w,h),
    west:face(u+d+w,v+d,d,h),south:face(u+d+w+d,v+d,w,h),
  }
  if(h===0)return{up:all.up}
  if(d===0)return{north:all.north}
  return all
}

export function vanillaBabyChicken(k){
  const{m,root:head,group,cycle}=k,ground=32.2
  m.channels=[];m.fixedTexture=true;m.allowOutline=false;m.draft=false
  m.summary='The original Minecraft 26.2 temperate chick, perched on your head with its vanilla low-poly model and 16×16 texture.'
  for(const part of source.parts){
    const[x,y,z]=part.offset,pivot=[x,ground+source.standingY-y,z]
    const bone=group('chick_'+part.name,head,pivot)
    for(const[index,cube]of part.cubes.entries()){
      const[a,b,c]=cube.origin,[w,h,d]=cube.size
      bone.cubes.push({name:'chick_'+part.name+'_'+index,origin:[x+a,ground+source.standingY-y-b-h,z+c],size:[w,h,d],uv:unfolded(cube.uv,cube.size)})
    }
    if(part.name.endsWith('wing')){const sign=part.name==='left_wing'?-1:1;cycle(bone,'rotation',t=>[0,0,sign*6*Math.sin(t*Math.PI*2)],32)}
  }
  k.finish()
  const base=m.texture
  m.texture=base.then(async atlas=>{
    const{data,info}=await sharp(atlas.png).ensureAlpha().raw().toBuffer({resolveWithObject:true})
    const pixels=await sharp(readFileSync(new URL('minecraft-26.2.png',root))).ensureAlpha().raw().toBuffer()
    const[width,height]=source.textureSize
    for(let y=0;y<height;y++)pixels.copy(data,(64+y)*info.width*4,y*width*4,(y+1)*width*4)
    return{png:await sharp(data,{raw:info}).png().toBuffer(),emissive:atlas.emissive}
  })
  return m
}
