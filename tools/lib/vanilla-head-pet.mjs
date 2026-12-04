import {readFileSync} from 'node:fs'
import sharp from 'sharp'

const root=new URL('../../creator-examples/source-overrides/',import.meta.url)
const round=n=>Math.round(n*1e6)/1e6

function unfolded([u,v],[w,h,d],[tx,ty]=[0,64]){
  const face=(x,y,a,b)=>({uv:[x+tx,y+ty],uv_size:[a,b]})
  const all={up:face(u+d,v,w,d),down:face(u+d+w,v+d,w,-d),east:face(u,v+d,d,h),north:face(u+d,v+d,w,h),west:face(u+d+w,v+d,d,h),south:face(u+d+w+d,v+d,w,h)}
  if(h===0)return{up:all.up}
  if(d===0)return{north:all.north}
  if(w===0)return{east:all.east}
  return all
}

export function vanillaHeadPet(k){
  const{m,root:head,group,cycle}=k,directory=new URL(m.id+'/',root)
  const source=JSON.parse(readFileSync(new URL('vanilla-model.json',directory),'utf8'))
  const scale=source.scale??1,ground=32.2,parts=new Map(),origins=new Map()
  m.channels=[];m.fixedTexture=true;m.allowOutline=false;m.draft=false
  if(source.translucent){const geometry=m.geometry.bind(m);m.geometry=()=>{const file=geometry();file['minecraft:geometry'][0].description.spectra_translucent=true;return file}}
  m.summary=`A low-poly Minecraft ${m.title.toLowerCase()} perched on your head, with its vanilla pixel texture and gentle idle motion.`
  for(const part of source.parts){
    const parent=part.parent?parts.get(part.parent):head
    if(!parent)throw new Error('Unresolved vanilla model parent: '+part.parent)
    const inherited=part.parent?origins.get(part.parent):[0,0,0]
    const offset=part.offset.map((n,i)=>n+inherited[i]),[x,y,z]=offset
    origins.set(part.name,offset)
    const pivot=[x*scale,ground+(source.standingY-y)*scale,z*scale].map(round)
    const rotation=(part.rotation??[0,0,0]).map(n=>round(n*180/Math.PI))
    const bone=group('pet_'+part.name,parent,pivot,rotation);parts.set(part.name,bone)
    for(const[index,cube]of part.cubes.entries()){
      const[a,b,c]=cube.origin,[w,h,d]=cube.size
      bone.cubes.push({name:'pet_'+part.name+'_'+index,origin:[(x+a)*scale,ground+(source.standingY-y-b-h)*scale,(z+c)*scale].map(round),size:cube.size.map(n=>round(n*scale)),uv:unfolded(cube.uv,cube.size,cube.textureOffset),...(cube.mirror?{mirror:true}:{}),...(cube.inflate?{inflate:round(cube.inflate*scale)}:{})})
    }
    if(part.name==='head')cycle(bone,'rotation',t=>[.6*Math.sin(t*Math.PI*2),2*Math.sin(t*Math.PI*2),0])
    if(['tail','tail1'].includes(part.name))cycle(bone,'rotation',t=>[0,5*Math.sin(t*Math.PI*2),0])
    if(part.name.endsWith('gills'))cycle(bone,'rotation',t=>[0,part.name==='right_gills'?-2*Math.sin(t*Math.PI*2):2*Math.sin(t*Math.PI*2),0])
    if(source.idle==='spider'&&part.name.endsWith('_leg'))cycle(bone,'rotation',t=>[0,.7*Math.sin(t*Math.PI*2)*(part.name.startsWith('left')?1:-1),0])
    if(source.idle==='slime'&&part.name==='slime_anchor')cycle(bone,'scale',t=>{const breath=.022*Math.sin(t*Math.PI*2);return[1+breath,1-breath,1+breath]})
  }
  k.finish()
  const base=m.texture
  m.texture=base.then(async atlas=>{
    const{data,info}=await sharp(atlas.png).ensureAlpha().raw().toBuffer({resolveWithObject:true})
    const glow=await sharp(atlas.emissive).ensureAlpha().raw().toBuffer()
    const[width,height]=source.textureSize
    for(const layer of source.textures??[{file:'minecraft-26.2.png',offset:[0,64]}]){
      const pixels=await sharp(readFileSync(new URL(layer.file,directory))).ensureAlpha().raw().toBuffer()
      const[x,top]=layer.offset
      for(let y=0;y<height;y++)pixels.copy(data,((top+y)*info.width+x)*4,y*width*4,(y+1)*width*4)
    }
    if(source.emissive){
      const pixels=await sharp(readFileSync(new URL(source.emissive,directory))).ensureAlpha().raw().toBuffer()
      for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]){
        const from=(y*width+x)*4,to=((64+y)*info.width+x)*4
        pixels.copy(glow,to,from,from+4);pixels.copy(data,to,from,from+4)
      }
    }
    return{png:await sharp(data,{raw:info}).png().toBuffer(),emissive:await sharp(glow,{raw:info}).png().toBuffer()}
  })
  return m
}
