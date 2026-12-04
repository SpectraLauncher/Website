import { paintedTail } from './original-tail-art.mjs'

function rounded(k,p,name,o,s,mat,b=.4){
  b=Math.min(b,...s.map(v=>v*.23));const[x,y,z]=o,[w,h,d]=s
  k.box(p,name+'_core',[x+b,y,z],[w-2*b,h,d],mat)
  k.box(p,name+'_sides',[x,y+b,z+b],[w,h-2*b,d-2*b],mat)
}

function tails(k,index){
  const {m,root,group,box,cycle}=k
  m.channels[0].default=index===1?'#cf874c':index===6?'#e4ded9':index===2?'#b58b6a':'#aa8f6e'
  m.channels[1].default=index===6?'#bc6674':'#e6d9c4'
  m.channels[0].label='Fur';m.channels[1].label='Tail tips'
  if(index===13){
    box(root,'tail_mount',[-1,11,2.4],[2,2,1],'main')
    rounded(k,root,'rabbit_puff',[-2,10.6,2.8],[4,4,3.5],'soft',.75)
    for(const[x,y,z,w]of[[-1.8,12.5,5.3,1.3],[.6,13.4,4.7,1.3],[-.6,10.3,4.3,1.2],[1,11.3,5.2,1.2]])box(root,'fluff_'+x+'_'+y,[x,y,z],[w,w,w],'soft')
    return k.finish()
  }
  return paintedTail(k,index)
}

function pack(k,index){
  const{m,root,group,box}=k,wood=index===7
  m.channels[0].default=wood?'#a27645':'#886c50';m.channels[1].default=wood?'#d4ad62':'#bcaa87'
  m.channels[0].label=wood?'Wood':'Canvas';m.channels[1].label=wood?'Hardware':'Leather'
  rounded(k,root,'pack',[-3.4,12.5,2.7],[6.8,7.6,4.6],'main',.5)
  for(const sign of[-1,1]){
    box(root,'strap_'+sign,[sign*2.35-.35,12.6,7.3],[.7,7.4,.35],wood?'accent':'dark')
    box(root,'side_strap_'+sign,[sign*3.4-.18,13.3,3.4],[.36,5.7,3.5],wood?'accent':'dark')
    box(root,'buckle_'+sign,[sign*2.35-.5,15,7.6],[1,1.1,.25],'gold')
    box(root,'buckle_hole_'+sign,[sign*2.35-.22,15.25,7.78],[.44,.55,.12],'dark')
  }
  if(wood){
    for(let i=0;i<5;i++)box(root,'plank_groove_'+i,[-3.1+i*1.5,12.7,7.32],[.1,7,.1],'dark')
    const lid=group('chest_lid',root,[0,20,2.8])
    rounded(k,lid,'wood_lid',[-3.6,20,2.5],[7.2,1.9,5],'main',.35)
    for(const sign of[-1,1])box(lid,'lid_band_'+sign,[sign*2.35-.35,20,2.45],[.7,2,5.1],'accent')
    box(lid,'clasp',[-.7,19.5,7.6],[1.4,1.7,.3],'accent');box(lid,'keyhole',[-.15,19.8,7.93],[.3,.6,.1],'dark')
    box(root,'mouth',[-2.8,19.4,3.2],[5.6,.6,3.8],'eyes')
    for(let i=0;i<5;i++)box(lid,'lid_tooth_'+i,[-2.7+i*1.2,19.2,6.7],[.55,.9,.45],'white')
    k.m.animate(lid,'rotation',[[0,[0,0,0]],[2.6,[0,0,0]],[3.1,[-18,0,0]],[3.7,[-18,0,0]],[4.2,[0,0,0]],[5,[0,0,0]]])
  }else{
    rounded(k,root,'front_pocket',[-2.5,13.2,7.2],[5,3.6,1.2],'main',.3)
    box(root,'pocket_flap',[-2.7,16.3,7.2],[5.4,.8,1.5],'soft')
    box(root,'pocket_snap',[-.35,16.1,8.65],[.7,.7,.15],'gold')
    for(const sign of[-1,1])rounded(k,root,'side_pocket_'+sign,[sign*3.5-.55,13.1,3.2],[1.1,3.9,3.4],'soft',.2)
    rounded(k,root,'bedroll',[-4,20.3,3.1],[8,2.6,3.3],'soft',.6)
    for(const sign of[-1,1])box(root,'roll_strap_'+sign,[sign*2.5-.3,20.2,2.95],[.6,2.8,3.6],'dark')
    for(let i=0;i<3;i++)box(root,'stitch_'+i,[-1.6+i*1.6,15.9,8.76],[.5,.1,.08],'accent')
  }
  return k.finish()
}

function tendrils(k,index){
  const{m,root,group,box,cycle}=k,warden=index===9
  m.channels[0].default=warden?'#30434a':'#382e4c';m.channels[1].default=warden?'#90cfca':'#b77fcd'
  m.channels[0].label='Limbs';m.channels[1].label='Energy'
  for(const sign of[-1,1])for(let n=0;n<(warden?4:3);n++){
    let p=group('tendril_'+sign+'_'+n,root,[sign*2.5,20-n*2,3.5],[0,sign*(n*6-8),0])
    const path=warden?[[sign*2.5,20-n*2],[sign*(10+n*.4),22-n*3],[sign*(13+n*.5),17-n*3]]:[[sign*2.5,20-n*2],[sign*(6+n*.5),22-n*2.5],[sign*(12+n*.5),20-n*3.5],[sign*(13+n*.5),17-n*3]]
    for(let i=0;i<path.length-1;i++){
      const[a,b]=[path[i],path[i+1]],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),center=[(a[0]+b[0])/2,(a[1]+b[1])/2,4.2+i*.55],width=(warden?.85:1.55)-i*.18
      const joint=group('tendril_'+sign+'_'+n+'_joint_'+i,p,[a[0],a[1],center[2]])
      box(joint,'arm_'+sign+'_'+n+'_'+i,[center[0]-width/2,center[1]-(len+.15)/2,center[2]-width/2],[width,len+.15,width],'main',{pivot:center,rotation:[0,0,Math.atan2(dx,dy)*180/Math.PI]})
      box(joint,'joint_light_'+sign+'_'+n+'_'+i,[b[0]-width*.55,b[1]-width*.5,center[2]-width*.5],[width*1.1,width,width],i>1?'glow':'accent')
      cycle(joint,'rotation',t=>[2*Math.sin((t-n*.1-i*.08)*Math.PI*2),sign*2*Math.sin((t-i*.1)*Math.PI*2),0]);p=joint
    }
  }
  return k.finish()
}

function blades(k,index){
  const{m,root,group,box,cycle}=k
  const holy=index===8,lightning=index===10,hollow=index===11,ender=index===12,mega=index===14,katana=index===15
  m.channels[0].default=holy?'#e2cb83':lightning?'#d6ecf1':hollow?'#71878d':ender?'#bd70d0':mega?'#a63c51':katana?'#d5c9b9':'#544659'
  m.channels[1].default=holy?'#f0e5c4':lightning?'#a7d6ef':hollow?'#a7cecb':ender?'#ecc4f1':mega?'#dc795d':katana?'#9e494b':'#9f82a9'
  m.channels[0].label='Blade';m.channels[1].label='Inlays'
  for(const sign of[-1,1]){
    const z=sign<0?3.6:4.7,weapon=group('crossed_blade_'+sign,root,[0,19,z],[0,0,sign*(mega?36:34)]),w=mega?3.6:hollow?2.8:1.7
    if(hollow){
      for(const side of[-1,1])box(weapon,'hollow_rail_'+sign+'_'+side,[side*1.1-.3,4,z],[.6,17,.75],'metal')
      for(let i=0;i<4;i++)box(weapon,'rail_bridge_'+sign+'_'+i,[-1.2,6+i*4,z],[2.4,.45,.75],'accent')
    }else if(katana){
      for(let i=0;i<5;i++)box(weapon,'curved_blade_'+sign+'_'+i,[-.6+i*.1,4+i*3.3,z],[1.2,3.4,.55],'metal')
      box(weapon,'polished_edge_'+sign,[-.75,4,z+.55],[.2,16.5,.08],'accent')
    }else{
      box(weapon,'blade_body_'+sign,[-w/2,5,z],[w,16,.8],'metal')
      for(const side of[-1,1])box(weapon,'bevel_'+sign+'_'+side,[side*w/2-.16,5,z-.08],[.32,16,.96],ender||lightning?'glow':'accent')
      box(weapon,'blade_point_'+sign,[-w*.3,3.4,z+.1],[w*.6,2,.6],'accent',{rotation:[0,0,12]})
    }
    if(mega||index===4)for(let i=0;i<6;i++)for(const side of[-1,1])box(weapon,'serration_'+sign+'_'+side+'_'+i,[side*(w/2+.18)-.35,5+i*2.3,z+.1],[.7,1,.6],'main',{rotation:[0,0,side*27]})
    const guard=holy?3.3:katana?1.8:2.7
    box(weapon,'cross_guard_'+sign,[-guard,21,z-.25],[guard*2,.75,1.3],holy||katana?'gold':'accent')
    for(const side of[-1,1])box(weapon,'guard_tip_'+sign+'_'+side,[side*(guard-.3)-.35,20.5,z-.35],[.7,1.6,1.5],holy?'gold':'main',{rotation:[0,0,side*18]})
    box(weapon,'grip_'+sign,[-.5,21.8,z],[1,4,.85],'dark')
    for(let i=0;i<5;i++)box(weapon,'grip_wrap_'+sign+'_'+i,[-.53,22+i*.68,z+.83],[1.06,.22,.1],katana?'soft':'accent',{rotation:[0,0,12]})
    rounded(k,weapon,'pommel_'+sign,[-.8,25.8,z-.2],[1.6,1,1.3],holy||katana?'gold':'accent',.2)
    if(!katana&&!hollow)for(let i=0;i<4;i++){
      box(weapon,'rune_vertical_'+sign+'_'+i,[-.15,7+i*3,z+.84],[.3,1.2,.12],ender||lightning?'glow':'soft')
      box(weapon,'rune_cross_'+sign+'_'+i,[-.4,7.6+i*3,z+.85],[.8,.22,.12],ender||lightning?'glow':'soft')
    }
    if(holy){box(weapon,'gold_cross_v_'+sign,[-.22,17.1,z+.86],[.44,3.3,.1],'gold');box(weapon,'gold_cross_h_'+sign,[-1.2,19,z+.87],[2.4,.4,.1],'gold')}
    if(lightning){
      for(let i=0;i<4;i++){
        const spark=group('spark_'+sign+'_'+i,weapon,[(i%2?1:-1)*2.1,7+i*4,z+.8])
        box(spark,'electric_arc_'+sign+'_'+i,[(i%2?1:-1)*2.1-.15,7+i*4,z+.8],[.3,2,.1],'glow',{rotation:[0,0,i%2?28:-28]})
        cycle(spark,'scale',t=>{const s=.4+.6*Math.sin((t+i*.18)*Math.PI*4)**2;return[s,s,s]})
      }
    }
  }
  return k.finish()
}

export function referenceBasedBack(k,index){
  if([0,1,2,6,13].includes(index))return tails(k,index)
  if(index===7||index===16)return pack(k,index)
  if(index===5||index===9)return tendrils(k,index)
  if(index!==3)return blades(k,index)
  const{m,root,group,box,cycle}=k;m.channels[0].default='#c4566b';m.channels[1].default='#7c9a63';m.channels[0].label='Fruit';m.channels[1].label='Leaves'
  for(const sign of[-1,1]){
    const fruit=group('cherry_'+sign,root,[sign*1.9,20.8,3.5],[0,0,sign*10])
    rounded(k,fruit,'cherry_'+sign,[sign*1.9-1.6,16.1,3.2],[3.2,3.3,3.1],'main',.55)
    box(fruit,'shine_'+sign,[sign*1.9-.8,18.3,6.25],[.65,.7,.1],'pink')
    box(fruit,'stem_'+sign,[sign*1.9-.15,19.1,4.4],[.3,2.7,.3],'dark',{rotation:[0,0,-sign*18]})
    box(fruit,'leaf_'+sign,[sign*1.6-.9,20.7,4.3],[1.8,.4,.9],'soft',{rotation:[0,0,-sign*25]})
    cycle(fruit,'rotation',t=>[0,0,sign*1.8*Math.sin(t*Math.PI*2)])
  }
  return k.finish()
}
