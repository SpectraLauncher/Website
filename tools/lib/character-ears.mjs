import {animalEarIdle} from './hybrid-animal-ears.mjs'

const gray=value=>'#'+value.toString(16).padStart(2,'0').repeat(3)

function dogEars(k){
  const{m,root,group}=k
  m.channels=[{label:'Fur',default:'#ac815a'},{label:'Inner ears',default:'#d99f9d'}]
  m.allowOutline=false;m.draft=false;m.length=16
  m.summary='Small folded puppy ears with warm fur, pink centers and a gentle, independent flick.'
  const rows=[[0,6],[0,6],[1,5],[1,5],[2,4]],width=6,height=5
  k.paintings.push(put=>{
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const[left,right]=rows[y],visible=x>=left&&x<right,inner=visible&&y>=2&&y<4&&x>left&&x<right-1
      const shade=y===0?168:x===left?168:x===right-1?208:248
      put(x,32+y,visible&&!inner?gray(shade):'#00000000')
      put(20+x,32+y,inner?gray(y===3?208:248):'#00000000')
      put(40+x,32+y,visible?gray(y>2?168:208):'#00000000')
    }
    for(let y=0;y<3;y++)for(let x=0;x<6;x++){
      const visible=x>=2-y&&x<4+y
      put(x,64+y,visible?gray(x===2-y?168:y===2?128:208):'#00000000')
    }
  })
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left',x=sign*2.6,base=31.25,z=-.2,ear=group('ear_'+side,root,[x,base+.1,z],[0,sign*8,-sign*24])
    const plane=(name,channel,at,uv,size,face='north')=>{
      const layer=group('color_'+channel+'_'+side+'_'+name,ear,[x,base,z])
      layer.cubes.push({name:side+'_'+name,origin:at,size,uv:{[face]:uv}})
      return layer
    }
    const origin=[x-1.5,base,z]
    plane('fur_profile',0,origin,{uv:[sign<0?6:0,32],uv_size:[sign*6,5]},[3,2.5,0])
    plane('inner_fur',1,[...origin],{uv:[20+(sign<0?6:0),32],uv_size:[sign*6,5]},[3,2.5,0])
    plane('back_fur',0,[x-1.5,base,z+.04],{uv:[40+(sign<0?0:6),32],uv_size:[-sign*6,5]},[3,2.5,0],'south')
    const hinge=[x,base+2.5,z],fold=group('ear_'+side+'_fold',ear,hinge,[125,0,0]),flap=group('color_0_'+side+'_fold',fold,hinge)
    flap.cubes.push({name:side+'_fold',origin:[x-1.5,hinge[1],z],size:[3,1.5,0],uv:{north:{uv:[sign<0?6:0,64],uv_size:[sign*6,3]}}})
    animalEarIdle(m,ear,side,3.2)
  }
  return k.finish()
}

function elfEars(k){
  const{m,root,group,box}=k,rows=[[7,8],[6,8],[5,8],[3,8],[1,7],[0,6],[0,5],[0,5],[1,4],[1,3]],width=8,height=10,pixel=.45
  m.channels=[{label:'Skin',default:'#e6c6b0'},{label:'Inner ear',default:'#cf9b91'}]
  m.allowOutline=false;m.draft=false;m.length=16
  m.summary='Short pointed elf ears with a broad attached base, a small lobe and a pink inner fold.'
  k.paintings.push(put=>{
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const[left,right]=rows[y],visible=x>=left&&x<right
      const inner=visible&&((y===4&&x>=2&&x<=4)||(y>=5&&y<=6&&x>=1&&x<=3)||(y===7&&x>=1&&x<=2)||(y===8&&x===2))
      const shade=y<4||x===right-1?248:y>7?168:208
      put(x,32+y,visible&&!inner?gray(shade):'#00000000')
      put(20+x,32+y,inner?gray(x===1?168:208):'#00000000')
      put(40+x,32+y,visible?gray(y>7?168:208):'#00000000')
    }
    for(let y=4;y<10;y++)for(const[offset,x]of[[0,0],[2,3]]){
      const[left,right]=rows[y]
      put(offset,64+y-4,x>=left&&x<right?gray(208):'#00000000')
    }
    for(let x=0;x<4;x++)for(const[offset,y]of[[0,4],[1,9]]){
      const[left,right]=rows[y]
      put(4+x,64+offset,x>=left&&x<right?gray(offset?168:248):'#00000000')
    }
  })
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left',x=sign*3.55,base=28.5,z=-.8,bottom=base-4*pixel,ear=group('ear_'+side,root,[x,base,z],[0,sign*12,0])
    const origin=x-(sign<0?width*pixel:0)
    box(ear,side+'_ear_body',[sign<0?x-4*pixel:x,bottom,z],[4*pixel,6*pixel,.55],'main')
    const cube=m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name===side+'_ear_body')
    cube.uv={
      south:{uv:[40+(sign>0?4:0),36],uv_size:[-sign*4,6]},
      east:{uv:[sign>0?0:2,64],uv_size:[1,6]},west:{uv:[sign>0?2:0,64],uv_size:[1,6]},
      up:{uv:[4+(sign<0?4:0),64],uv_size:[sign*4,1]},down:{uv:[4+(sign<0?4:0),65],uv_size:[sign*4,1]},
    }
    for(const channel of[0,1]){
      const layer=group('color_'+channel+'_'+side+'_outer',ear,[x,base,z])
      layer.cubes.push({name:side+'_outer_'+channel,origin:[origin,bottom,z-.015],size:[width*pixel,height*pixel,0],uv:{north:{uv:[channel*20+(sign<0?width:0),32],uv_size:[sign*width,height]}}})
    }
    animalEarIdle(m,ear,side,1.2)
  }
  return k.finish()
}

export function characterEars(k,index){
  if(index===9)return elfEars(k)
  if(index===10)return dogEars(k)
  throw new Error('Unsupported character ear profile: '+index)
}
