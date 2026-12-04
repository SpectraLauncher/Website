import {hybridAnimalEars} from './hybrid-animal-ears.mjs'

function beam(k,parent,name,a,b,width,depth,material){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),center=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]
  k.box(parent,name,[center[0]-width/2,center[1]-(length+.12)/2,center[2]-depth/2],[width,length+.12,depth],material,{pivot:center,rotation:[0,0,Math.atan2(dx,dy)*180/Math.PI]})
}

export function referenceBasedEars(k,index){
  if([0,2,4].includes(index))return hybridAnimalEars(k,index)
  const {m,root,group,box,cycle}=k
  const palette=[['#e6e1d5','#c996a0'],['#953e46','#c47971'],['#cb8a4c','#e4c1a8'],['#463248','#9164ad'],['#be8555','#d8b7a5'],['#956d46','#c69b6b'],['#a28b77','#d6bdad'],['#53515a','#b997a4'],['#a4845f','#c6a188'],['#ac8c7c','#dbb8aa'],['#ad835d','#d6b7a0'],['#34323a','#aaa7a0']]
  m.channels[0].default=palette[index][0];m.channels[1].default=palette[index][1]
  m.channels[0].label=[1,3,5].includes(index)?'Horn':'Outer fur';m.channels[1].label=[1,3,5].includes(index)?'Tips':'Inner ears'
  for(const sign of[-1,1]){
    const side=index===8||index===9,base=side?29.2:31.5,ear=group('ear_'+sign,root,[sign*(side?4.1:3.1),base+.2,0])
    if(index===1||index===3){
      const points=index===1?[[3,31.6],[4.4,32.7],[5.2,34.3],[5.35,35.8],[4.9,37.1],[4.2,38.1]]:[[3,31.6],[4.8,31.8],[6.3,33.1],[6.25,34.7],[5.3,35.9],[4.3,35.7],[4.1,34.8]]
      for(let i=0;i<points.length-1;i++){
        const a=[points[i][0]*sign,points[i][1],.3+i*.18],b=[points[i+1][0]*sign,points[i+1][1],.3+(i+1)*.18],w=1.5-i*.2
        beam(k,ear,'curved_horn_'+sign+'_'+i,a,b,Math.max(.35,w),Math.max(.4,w),i===points.length-2?'accent':'main')
        if(i<3)box(ear,'horn_ring_'+sign+'_'+i,[a[0]-w*.53,a[1]-.12,a[2]-w*.52],[w*1.06,.22,w*1.04],'accent')
      }
    }else if(index===5){
      const trunk=[[3,31.6,1],[4.8,33,1],[6.2,35.2,1],[6.8,37.5,1],[6.6,39,1]]
      for(let i=0;i<trunk.length-1;i++)beam(k,ear,'antler_beam_'+sign+'_'+i,[trunk[i][0]*sign,trunk[i][1],1],[trunk[i+1][0]*sign,trunk[i+1][1],1],1.05-i*.17,.7,i>1?'accent':'main')
      for(const[i,[x,y,tx,ty]]of[[4.8,33,3.8,36],[6,34.8,8.2,36.6],[6.7,37,8.5,39.4]].entries())beam(k,ear,'tine_'+sign+'_'+i,[sign*x,y,1],[sign*tx,ty,1],.65-i*.12,.55,'main')
    }else if(index===11){
      box(ear,'panda_round_center_'+sign,[sign*3.2-1.1,31.9,-.6],[2.2,2.9,1.2],'main')
      box(ear,'panda_round_side_'+sign,[sign*3.2-1.5,32.4,-.45],[3,1.8,.9],'main')
      box(ear,'panda_inner_'+sign,[sign*3.2-.75,32.4,-.7],[1.5,1.7,.12],'soft')
    }else{
      const floppy=index===10,height=index===7?7.6:index===0?4.7:index===6?4.8:3.9,width=index===7?1.9:index===0?2.8:2.6
      const shape=group('ear_shape_'+sign,ear,[sign*(side?4.1:3.1),base+.2,0],[side?12:0,0,floppy?sign*132:side?sign*68:-sign*(index===7?8:18)])
      const x=sign*(side?4.1:3.1)
      box(shape,'fur_base_'+sign,[x-width/2,base,-.6],[width,height*.4,1.2],'main')
      box(shape,'fur_middle_'+sign,[x-width*.4,base+height*.4,-.52],[width*.8,height*.36,1.05],'main')
      box(shape,'fur_tip_'+sign,[x-width*.24,base+height*.76,-.38],[width*.48,height*.24,.8],index===0?'dark':'main')
      box(shape,'inner_base_'+sign,[x-width*.29,base+.5,-.69],[width*.58,height*.36,.16],'soft')
      box(shape,'inner_tip_'+sign,[x-width*.18,base+.5+height*.34,-.6],[width*.36,height*.28,.14],'soft')
      if(index===0||index===2)box(shape,'pale_fluff_'+sign,[x-width*.4,31.55,-.77],[width*.8,.5,.18],'white')
    }
    if(![1,3,5,11].includes(index))cycle(ear,'rotation',t=>[.8*Math.sin((t+sign*.17)*Math.PI*2),0,sign*1.2*Math.sin(t*Math.PI*2)])
  }
  return k.finish()
}
