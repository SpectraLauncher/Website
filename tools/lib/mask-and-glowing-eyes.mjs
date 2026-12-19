const gray=value=>'#'+value.toString(16).padStart(2,'0').repeat(3)

function gasMask(k){
  const{m,root,group,box}=k
  m.channels=[{label:'Rubber',default:'#68734f'},{label:'Filters',default:'#a2a176'}]
  m.allowOutline=false;m.draft=false;m.length=4
  m.summary='A compact gas mask with two angled square filters, a central respirator and pixel-painted head straps.'
  const visible=(face,x,y)=>face==='north'?y===1||y>=2&&y<=4&&(x===0||x===7)||y===4&&(x===3||x===4)||y===5&&x>=1&&x<=6||y===6&&x>=1&&x<=6||y===7&&x>=2&&x<=5:face==='south'?y===1||y===5:y===1||y===5||x<2&&y===6
  k.paintings.push(put=>{
    for(let y=0;y<8;y++)for(let x=0;x<8;x++)for(const[face,left,top]of[['north',0,32],['south',12,32],['east',24,32],['west',36,32]])put(left+x,top+y,visible(face,x,y)?gray(y===1?x%3===0?248:208:y===5?208:168):'#00000000')
  })
  const mask=group('gas_mask',root,[0,26,-4.65])
  box(mask,'mask_straps',[-4.6,24,-4.65],[9.2,8,9.3],'main')
  const straps=m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name==='mask_straps')
  straps.uv={north:{uv:[0,32],uv_size:[8,8]},south:{uv:[12,32],uv_size:[8,8]},east:{uv:[32,32],uv_size:[-8,8]},west:{uv:[36,32],uv_size:[8,8]}}
  let cursor=0
  const paintedBox=(parent,name,origin,size,material,paint)=>{
    box(parent,name,origin,size,material)
    const cube=m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name===name)
    for(const face of Object.keys(cube.uv)){
      const left=cursor%16*8,top=64+Math.floor(cursor/16)*8;cursor++
      cube.uv[face]={uv:[left,top],uv_size:[4,4]}
      k.paintings.push(put=>{for(let y=0;y<4;y++)for(let x=0;x<4;x++)put(left+x,top+y,gray(paint(face,x,y)))})
    }
  }
  paintedBox(mask,'respirator',[-.9,24.5,-5.7],[1.8,3.1,1.4],'main',(face,x,y)=>face==='north'?(y===1||y===3?128:x===0?168:208):face==='up'?248:168)
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left',filter=group('filter_'+side,mask,[sign*2.7,25.2,-4.4],[5,-sign*18,0])
    paintedBox(filter,'filter_'+side,[sign*2.7-1.4,23.8,-6.2],[2.8,2.8,1.8],'soft',(face,x,y)=>face==='north'?(x===0||x===3||y===0||y===3?208:y===1?128:168):face==='up'?248:168)
  }
  m.animate(mask,'rotation',[[0,[0,0,0]],[4,[0,0,0]]])
  return k.finish()
}

function glowingEyes(k,kind){
  const{m,root,group}=k
  const tall=kind==='tall',big=kind==='big'
  m.channels=big?[{label:'Glow',default:'#e68ad4'},{label:'Core',default:'#fff2fa'}]:tall?[{label:'Glow',default:'#6bd3df'},{label:'Core',default:'#ecfbff'}]:[{label:'Glow',default:'#a278e3'},{label:'Core',default:'#f6edff'}]
  m.allowOutline=false;m.draft=false;m.length=4
  m.summary=big?'Two large square eye lights, with bright inner highlights and independently colored emissive glow.':tall?'Two narrow vertical eye lights, with a bright core and independently colored emissive glow.':'Two wide pixel eye lights, with a bright inner core and independently colored emissive glow.'
  const eye=(x,y)=>tall?(x===2||x===5)&&(y===4||y===5):(x===1||x===2||x===5||x===6)&&(y===4||big&&y===5)
  const core=(x,y)=>big?y===4&&(x===2||x===5):tall?y===4:x===2||x===5
  k.paintings.push(put=>{
    for(let y=0;y<8;y++)for(let x=0;x<8;x++)for(const channel of[0,1]){
      const visible=eye(x,y)&&Number(core(x,y))===channel
      put(channel*24+x,32+y,visible?gray(channel?248:tall?168:208):'#00000000',visible)
    }
  })
  const eyes=group('eye_lights',root,[0,26.5,-4.04])
  for(const channel of[0,1]){
    const layer=group('color_'+channel+'_eye_lights',eyes,[0,26.5,-4.04])
    layer.cubes.push({name:channel?'eye_core':'eye_glow',origin:[-4,23,-4.04],size:[8,8,0],uv:{north:{uv:[channel*24,32],uv_size:[8,8]}}})
  }
  m.animate(eyes,'rotation',[[0,[0,0,0]],[4,[0,0,0]]])
  return k.finish()
}

export function maskAndGlowingEyes(k,index){
  if(index===1)return gasMask(k)
  if([3,5,6].includes(index))return glowingEyes(k,index===3?'big':index===6?'tall':'wide')
  throw new Error('Unsupported mask or eye effect: '+index)
}
