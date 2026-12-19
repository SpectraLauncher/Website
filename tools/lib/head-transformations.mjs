const gray=value=>'#'+value.toString(16).padStart(2,'0').repeat(3)
const stone=['22321232','23233212','12322331','33212322','22323123','13222332','23213223','32122312']

export function headTransformation(k,index){
  const{m,root,group,box}=k
  m.hiddenParts=['head'];m.allowOutline=false;m.draft=false;m.length=4
  if(index===0){
    m.channels=[];m.fixedTexture=true
    m.summary='Hide both skin layers of the player head, leaving the body unchanged.'
    m.animate(root,'rotation',[[0,[0,0,0]],[4,[0,0,0]]])
    return k.finish()
  }
  m.channels=[{label:'Shadow',default:'#38343f'},{label:'Eyes',default:'#d99aff'}]
  m.summary='A blocky Enderman head with luminous violet eyes and pixel shadows spreading over the shoulders.'
  const head=group('head',root,[0,24,0])
  box(head,'ender_head',[-4,24,-4],[8,8,8],'main')
  const cube=m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name==='ender_head')
  for(const[i,face]of Object.keys(cube.uv).entries())cube.uv[face]={uv:[i*8,64],uv_size:[8,8]}
  const torso=group('body',root,[0,24,0])
  box(torso,'shoulder_shadows',[-4.29,11.71,-2.29],[8.58,12.58,4.58],'main')
  const coat=m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name==='shoulder_shadows')
  coat.uv={north:{uv:[0,80],uv_size:[8,12]},south:{uv:[12,80],uv_size:[8,12]},east:{uv:[24,80],uv_size:[4,12]},west:{uv:[32,80],uv_size:[4,12]},up:{uv:[40,80],uv_size:[8,4]}}
  const eyes=group('color_1_ender_eyes',head,[0,27.5,-4.02])
  eyes.cubes.push({name:'ender_eyes',origin:[-4,24,-4.02],size:[8,8,0],uv:{north:{uv:[0,32],uv_size:[8,8]}}})
  k.paintings.push(put=>{
    for(let face=0;face<6;face++)for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      const value=Number(stone[(y+face)%8][(x+face*2)%8])
      put(face*8+x,64+y,gray([128,168,208,248][value]))
    }
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      const on=y===4&&(x===1||x===2||x===5||x===6)
      put(x,32+y,on?gray(x===2||x===5?248:208):'#00000000',on)
    }
    for(const[left,width]of[[0,8],[12,8],[24,4],[32,4]])for(let y=0;y<12;y++)for(let x=0;x<width;x++){
      const on=y===0||y===1&&(x<2||x>=width-2)||y===2&&(x===0||x===width-1)||y===3&&x===width-1
      put(left+x,80+y,on?gray([168,208,248][(x+y)%3]):'#00000000')
    }
    for(let y=0;y<4;y++)for(let x=0;x<8;x++)put(40+x,80+y,gray((x+y)%3===0?168:208))
  })
  m.animate(root,'rotation',[[0,[0,0,0]],[4,[0,0,0]]])
  return k.finish()
}
