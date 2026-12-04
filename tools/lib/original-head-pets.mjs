function rounded(k,parent,name,origin,size,material,bevel=.35){
  const [x,y,z]=origin,[w,h,d]=size
  bevel=Math.min(bevel,w*.24,h*.24,d*.24)
  k.box(parent,name+'_center',[x+bevel,y,z],[w-bevel*2,h,d],material)
  k.box(parent,name+'_edge',[x,y+bevel,z+bevel],[w,h-bevel*2,d-bevel*2],material)
}

function coat(k,index){
  for(const bone of k.m.bones)for(const cube of bone.cubes){
    const uv=cube.uv?.north?.uv
    if(!uv||uv[1]!==0||![0,24].includes(uv[0]))continue
    cube.uv=Object.fromEntries(['north','south','east','west','up','down'].map((face,i)=>[face,{uv:[i%3*16,64+Math.floor(i/3)*16],uv_size:[16,16]}]))
  }
  k.paintings.push(put=>{
    for(let face=0;face<6;face++)for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const patch=[[3,5,4],[12,3,3],[8,12,4],[14,12,2]].find(([px,py,r])=>Math.abs(x-px)+Math.abs(y-py)<r)
      const shade=Math.round(Math.max(100,Math.min(255,244-y*3-(face===5?26:0)-(x===15||y===15?14:0)+(patch?-14:0)+((x*13+y*7+index)%7===0?5:0))))
      put(face%3*16+x,64+Math.floor(face/3)*16+y,'#'+shade.toString(16).padStart(2,'0').repeat(3))
    }
  })
}

export function referenceBasedPet(k,index){
  const {m,root,group,box,cycle}=k
  const palette=[['#f5d365','#e5a84b'],['#b28ad6','#f2ad78'],['#383640','#ede6d7'],['#282537','#bf6b9c'],['#38323d','#a5404f'],['#e3e3db','#a9b5b9'],['#84c668','#caed9a'],['#393945','#757b98'],['#a38d72','#d7c6a9'],['#a8a6a2','#e1d8c8'],['#6d9d70','#997254'],['#dbd596','#f2e7af']]
  m.channels[0].default=palette[index][0];m.channels[1].default=palette[index][1]
  m.channels[0].label='Coat';m.channels[1].label='Markings'
  const animal=group('animal',root,[0,32.2,0]),head=group('animal_head',animal,[0,35.6,-1.6])
  const eye=(parent,x,y,z,w=.5,h=.65,material='eyes')=>{
    box(parent,'eye_'+x,[x-w/2,y,z],[w,h,.16],material)
    if(material==='eyes')box(parent,'eye_glint_'+x,[x-w*.25,y+h*.62,z-.07],[w*.3,h*.26,.08],'white')
  }
  const ears=(width,y,height,mat='main')=>{
    for(const sign of[-1,1]){
      box(head,'ear_base_'+sign,[sign*width-.65,y,-2.1],[1.3,height*.65,1],'main')
      box(head,'ear_tip_'+sign,[sign*width-.4,y+height*.65,-1.95],[.8,height*.35,.7],mat)
      box(head,'inner_ear_'+sign,[sign*width-.32,y+.35,-2.19],[.64,height*.65,.12],'soft')
    }
  }
  const feet=(frontZ=-.8,rearZ=2)=>{for(const sign of[-1,1])for(const z of[frontZ,rearZ])rounded(k,animal,'paw_'+sign+'_'+z,[sign*1.35-.6,32.2,z],[1.2,.95,1.3],'soft',.15)}
  const snout=(y=34.5,z=-3.7,w=2)=>{
    rounded(k,head,'muzzle',[-w/2,y,z],[w,1,1],'soft',.15)
    box(head,'nose',[-.27,y+.55,z-.15],[.54,.4,.3],'eyes')
    box(head,'mouth',[-.09,y+.2,z-.18],[.18,.4,.1],'dark')
  }
  if(index===0){
    rounded(k,animal,'downy_body',[-1.8,32.9,-1],[3.6,2.7,3.8],'main')
    rounded(k,head,'chick_head',[-1.85,35,-2.4],[3.7,2.8,3],'main')
    for(const sign of[-1,1]){eye(head,sign*1.12,36,-2.49,.47,.6);box(animal,'orange_toes_'+sign,[sign*.9-.45,32.15,-1.2],[.9,.45,1.8],'gold')
      const wing=group('fluffy_wing_'+sign,animal,[sign*1.7,34.4,1])
      rounded(k,wing,'wing_'+sign,[sign*1.85-.4,33.2,-.25],[.8,1.8,2.5],'soft',.2)
      cycle(wing,'rotation',t=>[0,0,sign*4*Math.sin(t*Math.PI*2)])}
    box(head,'upper_beak',[-.7,35.35,-3.15],[1.4,.55,.9],'gold');box(head,'lower_beak',[-.5,35.12,-2.95],[1,.25,.65],'accent')
    box(animal,'tail_feather',[-.7,34.1,2.5],[1.4,1.2,1.4],'soft',{rotation:[-25,0,0]})
  }else if(index===1){
    rounded(k,animal,'long_body',[-2,32.7,-.9],[4,2.7,5],'main')
    rounded(k,head,'axolotl_head',[-2.65,33.4,-3],[5.3,3.1,3.2],'main')
    box(head,'chin',[-2.3,33.3,-3.1],[4.6,.65,2.7],'soft')
    for(const sign of[-1,1]){eye(head,sign*1.6,34.5,-3.16,.65,.65)
      for(let i=0;i<3;i++){
        const gill=group('gill_'+sign+'_'+i,head,[sign*2.5,34.1+i*.7,-1.4],[0,0,sign*(i*35-35)])
        box(gill,'gill_stalk_'+sign+'_'+i,[sign<0?-3.8:2.5,34.1+i*.7,-1.5],[1.3,.35,.4],'soft')
        box(gill,'gill_frill_'+sign+'_'+i,[sign<0?-4.1:3.5,33.8+i*.7,-1.7],[.6,1.2,.8],'accent')
      }}
    box(head,'smile',[-.4,34,-3.22],[.8,.15,.1],'accent');feet()
    const tail=group('swimming_tail',animal,[0,33.8,3.7]);box(tail,'tail_stem',[-.6,33,3.6],[1.2,1.7,3.2],'main');box(tail,'tail_fin',[-.15,32.9,4.3],[.3,2.5,3.6],'soft');cycle(tail,'rotation',t=>[0,12*Math.sin(t*Math.PI*2),0])
  }else if(index===2||index===5||index===8||index===9){
    rounded(k,animal,'haunches',[-2,32.6,-.7],[4,3.5,4.1],'main')
    rounded(k,animal,'chest',[-1.6,33,-1.45],[3.2,2.5,1.5],'soft')
    const w=index===9?4.7:4.5
    rounded(k,head,'animal_face',[-w/2,34.7,-2.9],[w,3.1,3.4],'main')
    if(index===2){
      box(head,'white_face_patch',[-1.5,34.75,-3.02],[2.5,2.75,.25],'soft')
      box(head,'white_forehead',[-.3,37.25,-3.05],[1.3,.55,.27],'soft')
      for(const sign of[-1,1])eye(head,sign*1.2,35.95,-3.2,.55,.8)
      ears(1.6,37.5,1.8);snout(34.85,-3.55,1.8)
    }else if(index===8){
      for(const sign of[-1,1]){
        box(head,'eye_mask_'+sign,[sign*1.1-.85,35.45,-3.06],[1.7,1.5,.25],'dark')
        eye(head,sign*1.2,35.95,-3.34,.5,.5)
      }
      ears(1.6,37.3,1.25,'soft');snout(34.7,-3.9,2.1)
      box(head,'brow_mark',[-.38,36.8,-3.19],[.76,1,.2],'soft')
    }else{
      for(const sign of[-1,1]){box(head,'cheek_'+sign,[sign*1.4-.7,34.75,-3.02],[1.4,1.35,.35],'soft');eye(head,sign*1.27,36.1,-3.15,.6,.6)}
      ears(1.6,37.4,index===9?2.1:1.75);snout(34.8,-4.05,index===9?2.2:1.8)
    }
    feet()
    const tail=group('tail',animal,[0,33.5,2.7],[0,index===2?-24:28,0])
    if(index===2){
      let p=tail
      for(let i=0;i<5;i++){const joint=group('upright_tail_'+i,p,[0,33.3+i*.95,3.3+i*.25],[i===0?20:-8,0,0]);box(joint,'tail_'+i,[-.5,33.1+i*.95,3+i*.25],[1,1.2,1],i===4?'soft':'main');p=joint}
    }else{
      for(let i=0;i<5;i++){const w=2.2-i*.23;rounded(k,tail,'bushy_tail_'+i,[-w/2,33+i*.15,2.6+i*.8],[w,1.8-i*.15,1.3],index===8?(i%2?'dark':'main'):i>2?'soft':'main',.2)}
    }
    cycle(tail,'rotation',t=>[0,7*Math.sin(t*Math.PI*2),0])
  }else if(index===3){
    rounded(k,head,'shadow_cube',[-2.25,34.4,-2.2],[4.5,4.1,4.4],'main')
    for(const sign of[-1,1]){
      eye(head,sign*1.25,36,-2.35,.95,.8,'glow')
      box(head,'pupil_'+sign,[sign*1.25-.15,36.1,-2.43],[.3,.6,.1],'white')
      box(animal,'arm_'+sign,[sign*2.3-.35,32.8,-.25],[.7,2.9,.8],'main')
      box(animal,'leg_'+sign,[sign*1-.4,32.15,-.3],[.8,2.6,.9],'main')
    }
  }else if(index===4){
    rounded(k,animal,'abdomen',[-2,33,0],[4,2.3,3.6],'main',.5)
    rounded(k,head,'thorax',[-2.2,33.2,-2.4],[4.4,2.5,2.8],'main',.5)
    for(const sign of[-1,1]){
      eye(head,sign*.85,34.2,-2.55,.7,.7,'accent');eye(head,sign*1.7,34.45,-2.42,.4,.4,'accent')
      box(head,'fang_'+sign,[sign*.65-.2,32.8,-2.9],[.4,1,1],'dark')
      for(let i=0;i<4;i++){
        const z=-1.7+i*1.1,angle=sign*(i*23-35),leg=group('leg_'+sign+'_'+i,animal,[sign*1.8,33.8,z],[0,angle,0])
        box(leg,'upper_leg_'+sign+'_'+i,[sign<0?-4.4:1.7,33.5,z-.3],[2.7,.6,.6],'main',{pivot:[sign*1.8,33.8,z],rotation:[0,0,sign*19]})
        box(leg,'lower_leg_'+sign+'_'+i,[sign*4.2-.25,32.25,z-.25],[.5,1.8,.5],'dark',{rotation:[0,0,-sign*20]})
        cycle(leg,'rotation',t=>[0,2*Math.sin((t+i*.13)*Math.PI*2),sign*1.5*Math.sin((t+i*.13)*Math.PI*2)])
      }
    }
  }else if(index===6||index===11){
    if(index===6){
      rounded(k,animal,'slime_core',[-1.75,33,-1.75],[3.5,3.5,3.5],'main')
      for(const sign of[-1,1]){
        box(animal,'slime_rim_x_'+sign,[sign*2.55-.25,32.35,-2.8],[.5,5.1,5.6],'soft')
        box(animal,'slime_rim_z_'+sign,[-2.3,32.35,sign*2.55-.25],[4.6,5.1,.5],'soft')
      }
      box(animal,'slime_top',[-2.3,37,-2.3],[4.6,.5,4.6],'soft')
      for(const sign of[-1,1])eye(animal,sign*1.2,35.1,-2.84,.85,.85)
      box(animal,'slime_mouth',[-.5,33.8,-2.85],[1,.7,.12],'dark')
      box(animal,'slime_glint',[-1.8,36.3,-2.92],[1.25,.4,.12],'white')
    }else{
      rounded(k,animal,'sulfur_body',[-2.6,32.4,-2.6],[5.2,4.5,5.2],'main',.45)
      for(const [x,y,z,w]of[[-2.7,33,-1.4,1],[1.7,34,1.2,1.2],[-1.6,36.5,.8,1.3],[.8,32.2,-1.9,1.1]])box(animal,'mineral_'+x,[x,y,z],[w,w,w],'soft')
      for(const sign of[-1,1])eye(animal,sign*1.3,34.3,-2.7,.65,.8)
      box(animal,'small_mouth',[-.35,33.2,-2.75],[.7,.4,.15],'accent')
    }
    cycle(animal,'scale',t=>[1+.02*Math.sin(t*Math.PI*2),1-.025*Math.sin(t*Math.PI*2),1+.02*Math.sin(t*Math.PI*2)])
  }else if(index===7||index===10){
    rounded(k,animal,'bird_body',[-1.5,33,-.3],[3,2.7,3.9],index===10?'soft':'main')
    rounded(k,head,'bird_head',[-1.55,35,-1.9],[3.1,2.4,2.7],'main')
    for(const sign of[-1,1]){
      eye(head,sign*1.05,36,-2.03,.4,.45)
      box(animal,'bird_leg_'+sign,[sign*.8-.18,32.2,.2],[.36,1.2,.4],index===10?'gold':'dark')
      box(animal,'bird_toes_'+sign,[sign*.8-.5,32.12,-.45],[1,.25,1.5],index===10?'gold':'dark')
      const wing=group('folded_wing_'+sign,animal,[sign*1.5,34.8,1])
      for(let i=0;i<3;i++)box(wing,'feather_'+sign+'_'+i,[sign*1.55-.32,33.5-i*.2,.2+i*.55],[.64,1.6,1.5],i===2?'accent':'main',{rotation:[15,0,0]})
      cycle(wing,'rotation',t=>[0,0,sign*2*Math.sin(t*Math.PI*2)])
    }
    box(head,'bill',[-(index===10?1:.5),35.2,-3.2],[index===10?2:1,index===10?.35:.6,1.5],index===10?'gold':'dark')
    if(index===10){box(head,'white_neck_ring',[-1.3,34.8,-1.65],[2.6,.4,2.4],'white');box(animal,'cream_wingbar',[-1.8,33.8,1.1],[3.6,.4,1.4],'white')}
    box(animal,'tail',[-1,33.6,2.4],[2,.65,2.1],'main',{rotation:[-22,0,0]})
  }
  if(index===3){
    rounded(k,head,'beanie',[-2.45,38,-2.35],[4.9,1.3,4.7],'red')
    rounded(k,head,'ribbed_cuff',[-2.55,37.8,-2.45],[5.1,.55,4.9],'red')
    box(head,'beanie_seam',[-.15,38.5,-2.5],[.3,.7,.16],'pink')
  }
  coat(k,index)
  if(![4,6,11].includes(index))cycle(head,'rotation',t=>[1.2*Math.sin(t*Math.PI*2),3.2*Math.sin(t*Math.PI*2),0])
  return k.finish()
}
