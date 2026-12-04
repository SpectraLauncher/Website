const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2)

function beam(k,parent,name,a,b,width,depth,material){
  const d=b.map((v,i)=>v-a[i]),length=Math.hypot(...d),p=mid(a,b)
  const rotation=[Math.atan2(d[2],Math.hypot(d[0],d[1]))*180/Math.PI,0,Math.atan2(-d[0],-d[1])*180/Math.PI]
  k.box(parent,name,[p[0]-width/2,p[1]-length/2,p[2]-depth/2],[width,length,depth],material,{pivot:p,rotation})
}

function armoredBox(k,parent,name,center,size){
  const[x,y,z]=center,[w,h,d]=size
  k.box(parent,name+'_core',[x-w/2+.24,y-h/2,z-d/2],[w-.48,h,d],'metal')
  k.box(parent,name+'_bevel',[x-w/2,y-h/2+.24,z-d/2+.22],[w,h-.48,d-.44],'main')
}

export function mechWingSculpture(k){
  const{root,group,box,cycle,paintings}=k,structure=group('mech_3d',root,[0,20,4])
  paintings.push(put=>{for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    const level=[222,250,205,186,174,164,151,134][y]+(x===0?9:x===7?-8:0),shade=Math.min(255,level)
    put(16+x,y,'#'+shade.toString(16).repeat(3))
  }})
  const paths=[[[17,24.6,6.5],[25.5,26.2,7.1]],[[17.8,21,6.8],[26,19.5,7.6]],[[16.5,17.4,7],[24.2,11.8,8]],[[14.8,14.7,7.3],[19.1,5.6,8.6]]]
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left',wing=group('mech_'+side,structure,[sign*2.7,20.5,3.8],[0,sign*10,0])
    armoredBox(k,wing,'motor_'+side,[sign*2.9,20.5,3.9],[2.8,4,2.4])
    box(wing,'motor_panel_'+side,[sign*2.9-.85,19.25,5.15],[1.7,2.5,.2],'dark')
    for(let i=0;i<3;i++)box(wing,'vent_'+side+'_'+i,[sign*2.9-.55,19.6+i*.6,5.38],[1.1,.18,.12],'accent')
    box(wing,'power_status_'+side,[sign*2.9-.4,22,5.15],[.8,.24,.14],'glow')
    beam(k,wing,'upper_link_'+side,[sign*3.1,21.2,4.2],[sign*6.8,23,5.1],1.7,1.7,'metal')
    beam(k,wing,'fore_link_'+side,[sign*6.8,23,5.1],[sign*10,22,6],1.6,1.5,'metal')
    armoredBox(k,wing,'upper_pivot_'+side,[sign*6.8,23,5.1],[2,2,2])
    const elbow=group('mech_'+side+'_knuckle',wing,[sign*10,22,6])
    armoredBox(k,elbow,'knuckle_'+side,[sign*10,22,6],[3.3,3.4,2.8])
    box(elbow,'bolt_socket_'+side,[sign*10-1,21,7.45],[2,2,.2],'dark')
    box(elbow,'bolt_'+side,[sign*10-.6,21.4,7.68],[1.2,1.2,.25],'metal')
    for(const[i,[middle,end]]of paths.entries()){
      const a=[sign*10,22,6],b=[sign*middle[0],middle[1],middle[2]],c=[sign*end[0],end[1],end[2]]
      beam(k,elbow,'proximal_'+side+'_'+i,a,b,1.2,1.2,'metal')
      armoredBox(k,elbow,'finger_joint_'+side+'_'+i,b,[1.8,1.8,1.8])
      const tip=group('mech_'+side+'_finger_'+i,elbow,b)
      beam(k,tip,'distal_'+side+'_'+i,b,c,.9,1,'metal')
      const start=b.map((v,j)=>v+(j===1?-.7:j===2?.8:0)),endBlade=c.map((v,j)=>v+(j===1?-.7:j===2?.8:0))
      beam(k,tip,'energy_edge_'+side+'_'+i,start,endBlade,1.3,.22,'accent')
      beam(k,tip,'plasma_core_'+side+'_'+i,start,endBlade,.42,.3,'glow')
      box(tip,'tip_cap_'+side+'_'+i,[c[0]-.7,c[1]-.7,c[2]-.6],[1.4,1.4,1.2],'main')
      cycle(tip,'rotation',t=>[0,sign*2*Math.sin((t-i*.06)*Math.PI*2),sign*.7*Math.sin((t-i*.06)*Math.PI*2)],32)
    }
    cycle(wing,'rotation',t=>[.5*Math.sin(t*Math.PI*2),sign*3.5*Math.sin(t*Math.PI*2),0],32)
    cycle(elbow,'rotation',t=>[0,sign*3*Math.sin((t-.1)*Math.PI*2),0],32)
  }
  return structure
}
