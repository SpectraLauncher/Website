const profiles={
  0:{kind:'kitsune',fur:'#e6dfd0',inner:'#cb6172',anchor:2.65,tilt:5,back:7,yaw:12,pixel:.21,columns:18,volumes:[[3,15,11,20,.8],[7,13,3,12,.5]],rows:[[10,11],[10,12],[9,12],[9,13],[8,13],[8,14],[7,14],[7,15],[6,15],[6,15],[5,15],[5,16],[4,16],[4,16],[3,16],[2,16],[2,16],[1,17],[0,16],[2,15]]},
  2:{kind:'fox',fur:'#d58b4a',inner:'#f0cbb0',anchor:2.7,tilt:12,back:6,yaw:15,pixel:.21,columns:18,volumes:[[3,15,8,16,.7],[8,15,2,9,.45]],rows:[[12,13],[11,14],[10,15],[9,16],[8,17],[7,17],[6,18],[5,18],[4,17],[3,16],[2,16],[1,15],[0,15],[1,15],[2,14],[3,13]]},
  4:{kind:'cat',fur:'#aaa0af',inner:'#dda0b3',anchor:2.65,tilt:4,back:5,yaw:12,pixel:.21,columns:14,volumes:[[2,12,7,14,.6],[5,11,2,8,.4]],rows:[[8,9],[7,10],[6,11],[5,12],[4,13],[3,14],[2,14],[1,14],[1,13],[0,13],[0,12],[1,12],[1,12],[2,11]]},
  6:{kind:'wolf',fur:'#827b79',inner:'#ddc8b7',anchor:2.2,base:31.35,tilt:5,back:3,yaw:10,pixel:.5,columns:7,z:.3,coarse:true,volumes:[[1,6,5,10,.75],[1,5,1,6,.6]],rows:[[2,4],[1,5],[1,6],[0,6],[0,6],[0,6],[0,6],[0,6],[1,6],[1,5]]},
  7:{kind:'bunny',fur:'#eee6df',inner:'#da9eae',anchor:2,base:30.35,tilt:5,back:2,yaw:8,pixel:.5,columns:5,z:.35,coarse:true,twitch:3.5,volumes:[[0,5,1,16,.55]],rows:[[1,4],[0,5],[0,5],[0,5],[0,5],[0,5],[0,5],[0,5],[0,5],[0,5],[0,5],[0,5],[0,5],[1,5],[1,4],[1,4]]},
  8:{kind:'deer',fur:'#b88b60',inner:'#e8cdb5',anchor:3.4,base:29.4,pin:[0,3],tilt:-2,back:3,yaw:7,pixel:.5,columns:9,z:.1,coarse:true,twitch:4,backPlane:true,volumes:[],rows:[[4,7],[2,8],[0,9],[0,9],[1,8],[3,6]]},
  11:{kind:'panda',fur:'#514b59',inner:'#28242f',anchor:2.5,base:31.15,tilt:6,back:3,yaw:6,pixel:.5,columns:7,z:.4,coarse:true,twitch:2.5,backPlane:true,volumes:[],rows:[[2,5],[1,6],[0,7],[0,7],[0,7],[1,6],[2,5]]},
}
const pulse=(time,at,width)=>Math.abs(time-at)<width/2?(1+Math.cos((time-at)*Math.PI*2/width))/2:0
const gray=value=>'#'+Math.round(value).toString(16).padStart(2,'0').repeat(3)

export function animalEarIdle(model,ear,side,amplitude=5.5){
  const sign=side==='right'?-1:1,at=sign<0?4.4:10.1,times=Array.from({length:321},(_,i)=>i/20)
  model.animate(ear,'rotation',times.map(time=>{
    const twitch=amplitude*pulse(time,at,.8)-amplitude/2.2*pulse(time,at+.55,.65),listen=1.6*pulse(time,at+2,2.4),quiet=.15*Math.sin(time*Math.PI/4)
    return[time,[.7*twitch,sign*listen,sign*(twitch+quiet)]]
  }))
}

export function hybridAnimalEars(k,index){
  const profile=profiles[index]
  if(!profile)throw new Error('Unsupported hybrid ear profile: '+index)
  const{m,root,group,box}=k,{rows,columns,pixel,volumes}=profile,height=rows.length
  const color=value=>gray(profile.coarse?[128,168,208,248].reduce((nearest,shade)=>Math.abs(shade-value)<Math.abs(nearest-value)?shade:nearest):value)
  m.channels=[{label:'Fur',default:profile.fur},{label:profile.kind==='kitsune'?'Inner ears & markings':'Inner ears',default:profile.inner}]
  m.allowOutline=false;m.draft=false;m.length=16
  m.summary={kitsune:'Tall fox-spirit ears with a tapered silhouette, rose inner fur and small ritual markings.',fox:'Wide fox ears with dark tips, creamy inner fur and occasional curious ear flicks.',cat:'Small pointed cat ears with shaded fur, inset pink centers and a gentle, independent twitch.',wolf:'Upright rounded wolf ears with coarse gray fur, pale centers and independent curious twitches.',bunny:'Long rabbit ears with ivory fur, pink centers and a slow, gentle twitch.',deer:'Wide fawn ears made from two-sided cutout profiles, with warm fur, cream centers and a subtle flick.',panda:'Rounded panda ears made from two-sided cutout profiles, with charcoal fur, dark centers and a quiet twitch.'}[profile.kind]
  const accent=(x,y)=>{
    const[left,right]=rows[y]
    if(profile.coarse)return y>1&&y<height-1&&x>=left+1&&x<right-1
    const inset=y>3&&y<height-2&&x>=left+2&&x<right-3
    const marking=profile.kind==='kitsune'&&y>=height-6&&y<height-4&&x>=right-2
    return inset||marking
  }
  k.paintings.push(put=>{
    for(let y=0;y<height;y++)for(let x=0;x<columns;x++){
      const[left,right]=rows[y],visible=x>=left&&x<right,inner=visible&&accent(x,y),edge=x===left||x===right-1
      let shade=edge?180:238
      if((x+y*2)%7===2)shade-=16
      if(profile.kind==='fox'&&y<4)shade=49+(x+y)%3*8
      if(profile.kind==='cat'&&y<2)shade=155
      if(profile.kind==='wolf'&&y<2)shade=168
      const back=shade-(y>height*.55&&y%4===0?32:12)
      const inside=x===left+2?158:y>height-5?196:(x+y)%5===0?222:252
      put(x,32+y,visible&&!inner?color(shade):'#00000000')
      put(20+x,32+y,inner?color(inside):'#00000000')
      put(40+x,32+y,visible?color(back):'#00000000')
    }
    for(const[n,[left,right,top,bottom]]of volumes.entries()){
      const start=64+n*20
      for(let y=top;y<bottom;y++)for(const[offset,x]of[[0,left],[2,right-1]]){
        const[lo,hi]=rows[y]
        put(offset,start+y-top,x>=lo&&x<hi?color(192+(x+y)%3*8):'#00000000')
      }
      for(let x=left;x<right;x++)for(const[offset,y]of[[0,top],[1,bottom-1]]){
        const[lo,hi]=rows[y]
        put(4+x-left,start+offset,x>=lo&&x<hi?color(offset?154:226):'#00000000')
      }
    }
  })
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left',x=sign*profile.anchor,base=profile.base??31.75,z=profile.z??-.3
    const pin=profile.pin??[columns/2,height],leftEdge=x-(sign<0?columns-pin[0]:pin[0])*pixel,bottom=base-(height-pin[1])*pixel
    const ear=group('ear_'+side,root,[x,base+.2,0],[profile.back,sign*profile.yaw,-sign*profile.tilt])
    for(const[n,[left,right,top,bottom,depth]]of volumes.entries()){
      const width=right-left,count=bottom-top,origin=x+(sign<0?pin[0]-right:left-pin[0])*pixel,name=side+'_backing_'+n,start=64+n*20
      box(ear,name,[origin,base+(pin[1]-bottom)*pixel,z],[width*pixel,count*pixel,depth],'main')
      const cube=m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name===name)
      cube.uv={
        south:{uv:[40+(sign<0?left:right),32+top],uv_size:[-sign*width,count]},
        east:{uv:[sign<0?2:0,start],uv_size:[1,count]},
        west:{uv:[sign<0?0:2,start],uv_size:[1,count]},
        up:{uv:[4+(sign<0?width:0),start],uv_size:[sign*width,1]},
        down:{uv:[4+(sign<0?width:0),start+1],uv_size:[sign*width,1]},
      }
    }
    const front=group('color_0_'+side+'_front',ear,[x,base,0])
    front.cubes.push({name:side+'_fur_profile',origin:[leftEdge,bottom,z-.015],size:[columns*pixel,height*pixel,0],uv:{north:{uv:[sign<0?columns:0,32],uv_size:[sign*columns,height]}}})
    const inner=group('color_1_'+side+'_inner',ear,[x,base,0])
    inner.cubes.push({name:side+'_inner_fur',origin:[leftEdge,bottom,z-.015],size:[columns*pixel,height*pixel,0],uv:{north:{uv:[20+(sign<0?columns:0),32],uv_size:[sign*columns,height]}}})
    if(profile.backPlane){
      const back=group('color_0_'+side+'_back',ear,[x,base,0])
      back.cubes.push({name:side+'_back_fur',origin:[leftEdge,bottom,z+.045],size:[columns*pixel,height*pixel,0],uv:{south:{uv:[40+(sign<0?0:columns),32],uv_size:[-sign*columns,height]}}})
    }
    animalEarIdle(m,ear,side,profile.twitch??5.5)
  }
  return k.finish()
}
