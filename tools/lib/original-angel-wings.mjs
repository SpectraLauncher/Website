import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

const art=fileURLToPath(new URL('../../creator-examples/source-overrides/original_mixed_angel_wings/wing-texture.png',import.meta.url))

export function paintedAngelWings(k){
  const {m,root,group,cycle}=k,width=16,height=31,bottom=1,split=40/64
  m.channels=[{label:'Coverts',default:'#ffffff'},{label:'Flight feathers',default:'#ffffff'}]
  m.allowOutline=false
  m.draft=false
  m.summary='Compact, rounded angel wings with layered painted feathers, long falling tips and a gentle articulated idle.'
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left',wing=group('wing_'+side,root,[sign*2.2,20.2,4.2],[0,sign*7,0])
    const outer=group('wing_'+side+'_fold',wing,[sign*(2.2+width/2),20.2,4.2],[0,sign*8,0])
    for(let col=0;col<2;col++)for(let row=0;row<2;row++){
      const parent=col?outer:wing,node=m.bone('color_'+row+'_'+parent.name+'_'+row,parent.name,[...parent.pivot])
      const x=sign>0?2.2+col*width/2:-2.2-(col+1)*width/2,y=bottom+(row===0?height*(1-split):0),h=height*(row===0?split:1-split)
      const uv=sign>0?[col*32,64+(row===0?0:80)]:[(col+1)*32,64+(row===0?0:80)],uvSize=[sign*32,row===0?80:48]
      node.cubes.push({name:'wing_panel_'+side+'_'+col+'_'+row,origin:[x,y,4.2],size:[width/2,h,0],uv:{south:{uv:[uv[0]+uvSize[0],uv[1]],uv_size:[-uvSize[0],uvSize[1]]}}})
    }
    cycle(wing,'rotation',t=>[.5*Math.sin(t*Math.PI*2),sign*2.5*Math.sin(t*Math.PI*2),0],32)
    cycle(outer,'rotation',t=>[0,sign*1.6*Math.sin((t-.07)*Math.PI*2),0],32)
  }
  k.finish()
  const base=m.texture
  const geometry=m.geometry.bind(m)
  m.geometry=()=>{const file=geometry();file['minecraft:geometry'][0].description.texture_height=256;return file}
  const extend=picture=>sharp(picture).extend({bottom:128,background:'#00000000'})
  m.texture=base.then(async atlas=>({png:await extend(atlas.png).composite([{input:art,left:0,top:64}]).png().toBuffer(),emissive:await extend(atlas.emissive).png().toBuffer()}))
  return m
}
