const gray=value=>'#'+value.toString(16).padStart(2,'0').repeat(3)

function wheat(k){
  const{m,root,group}=k
  m.channels=[{label:'Straw',default:'#b4924c'},{label:'Grains',default:'#e2c76c'}]
  m.allowOutline=false;m.draft=false;m.length=16
  m.summary='A small golden wheat sprig held at the corner of your mouth, with coarse grains and a quiet sway.'
  const sprig=group('wheat_sprig',root,[1,25.9,-3.98],[18,18,0]),width=16,height=5
  k.paintings.push(put=>{
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const stalk=y===2||((y===0||y===4)&&[1,4,7].includes(x)),grain=(y===1||y===3)&&[0,1,3,4,6,7].includes(x)
      put(x,32+y,stalk?gray(y===2?(x%3===0?168:208):128):'#00000000')
      put(24+x,32+y,grain?gray(y===1?248:208):'#00000000')
    }
  })
  for(const channel of[0,1]){
    const layer=group('color_'+channel+'_wheat',sprig,[1,25.9,-3.98])
    layer.cubes.push({name:channel?'wheat_grains':'wheat_straw',origin:[1,24.9,-9.38],size:[0,2,5.4],uv:{west:{uv:[channel*24,32],uv_size:[width,height]}}})
  }
  m.animate(sprig,'rotation',Array.from({length:161},(_,i)=>{const t=i/10;return[t,[.8*Math.sin(t*Math.PI/2),0,.4*Math.sin(t*Math.PI/4)]]}))
  return k.finish()
}

function glasses(k,summer){
  const{m,root,group,box}=k,width=18,height=6
  m.channels=summer?[{label:'Frame',default:'#e5ddcb'},{label:'Lenses',default:'#47808f'}]:[{label:'Frame',default:'#35323b'},{label:'Bridge',default:'#b99b77'}]
  m.allowOutline=false;m.draft=false;m.length=4
  m.summary=summer?'Chunky summer shades with blue lenses, a small pixel glint and close-fitting temples.':'Square nerdy glasses with open eye holes, a small contrasting bridge and close-fitting temples.'
  const pixel=(x,y)=>{
    const u=x>=9?17-x:x
    let rim=false,lens=false
    if(summer){
      const[left,right]=[[1,8],[0,8],[0,8],[1,8],[1,7],[2,6]][y],inside=u>=left&&u<right
      rim=inside&&(y===0||y===5||u===left||u===right-1)
      lens=inside&&!rim
    }else{
      const inside=u>=1&&u<=7&&(!(y===0||y===5)||u>=2&&u<=6)
      rim=inside&&(y===0||y===5||u===1||u===7)
    }
    const bridge=(x===8||x===9)&&y===(summer?1:2),hinge=(x===0||x===17)&&y===1
    const accent=summer?lens:bridge
    return{rim:rim||hinge||summer&&bridge,accent,shade:summer&&lens?(u===2&&y===1||u===3&&y===2?248:y>=3?128:168):y===0?248:208}
  }
  k.paintings.push(put=>{
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const p=pixel(x,y)
      put(x,32+y,p.rim?gray(p.shade):'#00000000')
      put(24+x,32+y,p.accent?gray(summer?p.shade:248):'#00000000')
    }
    for(let y=0;y<height;y++)for(let u=0;u<16;u++){
      const visible=u<14&&y===(u<9?1:2),shade=u===0?248:u>=9?168:208
      put(u,48+y,visible?gray(shade):'#00000000')
      put(24+u,48+y,visible?gray(shade):'#00000000')
    }
    for(let v=0;v<16;v++)for(let x=0;x<width;x++){
      put(x,64+v,v===15&&pixel(x,0).rim?gray(248):'#00000000')
      put(24+x,64+v,v===0&&pixel(x,5).rim?gray(168):'#00000000')
    }
  })
  const frame=group('glasses',root,[0,27.5,-4.65])
  box(frame,'glasses_shell',[-4.6,26,-4.65],[9.2,3,7.6],'main')
  const shell=m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name==='glasses_shell')
  shell.uv={north:{uv:[0,32],uv_size:[18,6]},east:{uv:[16,48],uv_size:[-16,6]},west:{uv:[24,48],uv_size:[16,6]},up:{uv:[0,64],uv_size:[18,16]},down:{uv:[24,64],uv_size:[18,16]}}
  const accent=group('color_1_'+(summer?'lenses':'bridge'),frame,[0,27.5,-4.65])
  accent.cubes.push({name:summer?'blue_lenses':'bridge_patch',origin:[-4.6,26,-4.65],size:[9.2,3,0],uv:{north:{uv:[24,32],uv_size:[18,6]}}})
  m.animate(frame,'rotation',[[0,[0,0,0]],[4,[0,0,0]]])
  return k.finish()
}

export function faceAccessory(k,index){
  if(index===0)return wheat(k)
  if(index===4||index===7)return glasses(k,index===4)
  throw new Error('Unsupported face accessory: '+index)
}
