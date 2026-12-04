const profiles={
  0:{kind:'kitsune',fur:'#e6dfd0',inner:'#cb6172',anchor:2.65,tilt:5,back:7,yaw:12,pixel:.21,columns:18,volumes:[[3,15,11,20,.8],[7,13,3,12,.5]],rows:[[10,11],[10,12],[9,12],[9,13],[8,13],[8,14],[7,14],[7,15],[6,15],[6,15],[5,15],[5,16],[4,16],[4,16],[3,16],[2,16],[2,16],[1,17],[0,16],[2,15]]},
  2:{kind:'fox',fur:'#d58b4a',inner:'#f0cbb0',anchor:2.7,tilt:12,back:6,yaw:15,pixel:.21,columns:18,volumes:[[3,15,8,16,.7],[8,15,2,9,.45]],rows:[[12,13],[11,14],[10,15],[9,16],[8,17],[7,17],[6,18],[5,18],[4,17],[3,16],[2,16],[1,15],[0,15],[1,15],[2,14],[3,13]]},
  4:{kind:'cat',fur:'#aaa0af',inner:'#dda0b3',anchor:2.65,tilt:4,back:5,yaw:12,pixel:.21,columns:14,volumes:[[2,12,7,14,.6],[5,11,2,8,.4]],rows:[[8,9],[7,10],[6,11],[5,12],[4,13],[3,14],[2,14],[1,14],[1,13],[0,13],[0,12],[1,12],[1,12],[2,11]]},
}
const pulse=(time,at,width)=>Math.abs(time-at)<width/2?(1+Math.cos((time-at)*Math.PI*2/width))/2:0
const gray=value=>'#'+Math.round(value).toString(16).padStart(2,'0').repeat(3)

export function hybridAnimalEars(k,index){
  const profile=profiles[index]
  if(!profile)throw new Error('Unsupported hybrid ear profile: '+index)
  const{m,root,group,box}=k,{rows,columns,pixel,volumes}=profile,height=rows.length
  m.channels=[{label:'Fur',default:profile.fur},{label:profile.kind==='kitsune'?'Inner ears & markings':'Inner ears',default:profile.inner}]
  m.allowOutline=false;m.draft=false;m.length=16
  m.summary={kitsune:'Tall fox-spirit ears with a tapered silhouette, rose inner fur and small ritual markings.',fox:'Wide fox ears with dark tips, creamy inner fur and occasional curious ear flicks.',cat:'Small pointed cat ears with shaded fur, inset pink centers and a gentle, independent twitch.'}[profile.kind]
  const accent=(x,y)=>{
    const[left,right]=rows[y]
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
      const back=shade-(y>height*.55&&y%4===0?32:12)
      const inside=x===left+2?158:y>height-5?196:(x+y)%5===0?222:252
      put(x,32+y,visible&&!inner?gray(shade):'#00000000')
      put(20+x,32+y,inner?gray(inside):'#00000000')
      put(40+x,32+y,visible?gray(back):'#00000000')
    }
    for(const[n,[left,right,top,bottom]]of volumes.entries()){
      const start=64+n*20
      for(let y=top;y<bottom;y++)for(const[offset,x]of[[0,left],[2,right-1]]){
        const[lo,hi]=rows[y]
        put(offset,start+y-top,x>=lo&&x<hi?gray(192+(x+y)%3*8):'#00000000')
      }
      for(let x=left;x<right;x++)for(const[offset,y]of[[0,top],[1,bottom-1]]){
        const[lo,hi]=rows[y]
        put(4+x-left,start+offset,x>=lo&&x<hi?gray(offset?154:226):'#00000000')
      }
    }
  })
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left',x=sign*profile.anchor,base=31.75,z=-.3
    const ear=group('ear_'+side,root,[x,base+.2,0],[profile.back,sign*profile.yaw,-sign*profile.tilt])
    for(const[n,[left,right,top,bottom,depth]]of volumes.entries()){
      const width=right-left,count=bottom-top,origin=x+(sign<0?columns/2-right:left-columns/2)*pixel,name=side+'_backing_'+n,start=64+n*20
      box(ear,name,[origin,base+(height-bottom)*pixel,z],[width*pixel,count*pixel,depth],'main')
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
    front.cubes.push({name:side+'_fur_profile',origin:[x-columns*pixel/2,base,z-.015],size:[columns*pixel,height*pixel,0],uv:{north:{uv:[sign<0?columns:0,32],uv_size:[sign*columns,height]}}})
    const inner=group('color_1_'+side+'_inner',ear,[x,base,0])
    inner.cubes.push({name:side+'_inner_fur',origin:[x-columns*pixel/2,base,z-.015],size:[columns*pixel,height*pixel,0],uv:{north:{uv:[20+(sign<0?columns:0),32],uv_size:[sign*columns,height]}}})
    const at=sign<0?4.4:10.1,times=Array.from({length:321},(_,i)=>i/20)
    m.animate(ear,'rotation',times.map(time=>{
      const twitch=5.5*pulse(time,at,.8)-2.5*pulse(time,at+.55,.65),listen=1.6*pulse(time,at+2,2.4),quiet=.15*Math.sin(time*Math.PI/4)
      return[time,[.7*twitch,sign*listen,sign*(twitch+quiet)]]
    }))
  }
  return k.finish()
}
