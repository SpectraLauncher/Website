import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import {paintedWingConfig} from './painted-wing-config.mjs'
import {mechWingSculpture} from './mech-wing-sculpture.mjs'

export function paintedWing(k){
  const{m,root,group,cycle,box}=k,config=paintedWingConfig[m.id]
  if(!config)throw new Error('Unknown painted wing '+m.id)
  const{width,height,bottom,pivot,fold,spread,amplitude}=config
  m.channels=config.labels.map((label,i)=>({label,default:config.colors[i]}));m.allowOutline=false
  m.draft=false
  m.summary='Original '+m.title.toLowerCase()+' with a painted shaded texture, independent material colors and articulated movement.'
  const planarRoot=config.mechanical?group('mech_2d',root,[0,pivot,4.2]):root
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left',wing=group('wing_'+side,planarRoot,[sign*2.2,pivot,4.2],[0,sign*spread,0])
    const outer=group('wing_'+side+'_fold',wing,[sign*(2.2+width/2),pivot,4.2],[0,sign*fold,0])
    for(let col=0;col<2;col++)for(let channel=0;channel<2;channel++){
      const parent=col?outer:wing,key='color_'+channel+'_'+parent.name
      const node=m.bones.find(b=>b.name===key)??m.bone(key,parent.name,[...parent.pivot])
      const x=sign>0?2.2+col*width/2:-2.2-(col+1)*width/2,uvX=channel*64+(sign>0?(col+1)*32:col*32)
      node.cubes.push({name:'panel_'+side+'_'+col+'_'+channel,origin:[x,bottom,4.2],size:[width/2,height,0],uv:{south:{uv:[uvX,64],uv_size:[-sign*32,128]}}})
    }
    cycle(wing,'rotation',t=>[.5*Math.sin(t*Math.PI*2),sign*amplitude*Math.sin(t*Math.PI*2),0],32)
    cycle(outer,'rotation',t=>[0,sign*amplitude*.65*Math.sin((t-.08)*Math.PI*2),0],32)
  }
  if(config.mechanical){
    mechWingSculpture(k)
    m.styles=[{id:'sculpted',label:'3D',hide:['mech_2d']},{id:'painted',label:'2D',hide:['mech_3d']}]
    m.summary='Articulated mechanical wings with volumetric motors, knuckles and four powered fingers. Includes an alternate painted 2D style.'
  }
  k.finish()
  const base=m.texture,geometry=m.geometry.bind(m),dir=new URL('../../creator-examples/source-overrides/'+m.id+'/',import.meta.url)
  m.geometry=()=>{const file=geometry();file['minecraft:geometry'][0].description.texture_height=256;return file}
  const extend=image=>sharp(image).extend({bottom:128,background:'#00000000'})
  m.texture=base.then(async atlas=>({png:await extend(atlas.png).composite([{input:fileURLToPath(new URL('wing-materials.png',dir)),left:0,top:64}]).png().toBuffer(),emissive:await extend(atlas.emissive).composite([{input:fileURLToPath(new URL('wing-emissive.png',dir)),left:0,top:64}]).png().toBuffer()}))
  return m
}
