function rounded(k,prefix,parent,x,y,z,w,h,d,material,bevel=.8){
  k.box(parent,prefix+'_middle',[x+bevel,y,z],[w-bevel*2,h,d],material)
  k.box(parent,prefix+'_sides',[x,y,z+bevel],[w,h,d-bevel*2],material)
}

export function referenceBasedHat(k,index){
  const {m,root,group,box,cycle}=k
  const palettes=[['#edb9d1','#fce3ee'],['#656065','#dcd5c6'],['#28262c','#514e59'],['#8849b3','#e9c25e'],['#34549e','#efc859'],['#e3b955','#bd4e59'],['#e3be77','#c94c4d'],['#2b2b35','#e0a1c8'],['#79543f','#b99b6f'],['#665448','#b89b78'],['#34353f','#5b83b6']]
  m.channels[0].default=palettes[index][0];m.channels[1].default=palettes[index][1]
  m.channels[0].label=index===5?'Gold':'Fabric';m.channels[1].label=index===5?'Jewels':'Trim'
  if(index===0){
    const bow=group('ribbon',root,[0,32.4,0],[0,-12,0])
    for(const sign of[-1,1]){
      const loop=group('ribbon_loop_'+sign,bow,[sign*.55,32.8,-1],[0,0,sign*10])
      rounded(k,'fold_'+sign,loop,sign<0?-4.5:.6,32.2,-1.7,3.9,2.9,1.3,'main',.5)
      box(loop,'pleat_'+sign,[sign<0?-3.8:1,32.5,-1.81],[2.5,.4,.15],'soft',{rotation:[0,0,sign*18]})
      box(bow,'hanging_ribbon_'+sign,[sign*1.1-.6,29.7,-.2],[1.2,3.3,.35],'main',{rotation:[0,0,sign*20]})
    }
    rounded(k,'knot',bow,-.7,32.15,-1.95,1.4,2.2,1.8,'accent',.2)
    cycle(bow,'rotation',t=>[0,0,1.4*Math.sin(t*Math.PI*2)])
  }else if(index===1){
    rounded(k,'cap',root,-4.55,31.7,-4.55,9.1,3.3,9.1,'main')
    rounded(k,'fur_cuff',root,-4.8,31.5,-4.8,9.6,1.25,9.6,'soft')
    box(root,'front_flap',[-4.3,32.1,-4.95],[8.6,2.35,.8],'soft')
    for(const sign of[-1,1]){
      const flap=group('ear_flap_'+sign,root,[sign*4.3,32,0],[0,0,sign*4])
      rounded(k,'flap_'+sign,flap,sign*4.4-.55,27.5,-2.8,1.1,4.7,5.6,'soft',.3)
      box(flap,'seam_'+sign,[sign*4.95-.12,28.2,-1.9],[.25,3,3.8],'main')
    }
    box(root,'badge',[-.7,32.7,-5.1],[1.4,1.2,.25],'accent')
  }else if(index===2){
    rounded(k,'broad_brim',root,-7.2,32,-6.5,14.4,.28,13,'main',2)
    rounded(k,'brim_edge',root,-6.8,32.3,-6.1,13.6,.18,12.2,'accent',1.8)
    rounded(k,'cylinder',root,-3.95,32.4,-3.95,7.9,4.6,7.9,'main',1.1)
    rounded(k,'crown_top',root,-3.6,36.95,-3.6,7.2,.35,7.2,'main',1)
    rounded(k,'band',root,-4.04,32.6,-4.04,8.08,.7,8.08,'dark',1.1)
    for(const sign of[-1,1])box(root,'chin_cord_'+sign,[sign*3.65,26.8,1.9],[.13,5.4,.13],'dark',{rotation:[0,0,-sign*8]})
  }else if(index===3){
    m.title='Jester hat'
    rounded(k,'jester_cap',root,-4.35,31.6,-4.35,8.7,2.4,8.7,'main')
    rounded(k,'hem',root,-4.5,31.5,-4.5,9,.8,9,'accent')
    for(let i=0;i<3;i++){
      const sign=i===0?-1:1,x=i===2?0:sign*2.8,z=i===2?2.3:-.7
      const horn=group('fabric_peak_'+i,root,[x,33,z])
      const curve=[[0,0,2.7],[.7,1.4,2.4],[1.7,2.4,2],[2.8,2.1,1.6],[3.6,.9,1.1]]
      for(const[j,[out,up,w]]of curve.entries()){
        const xx=i===2?0:x+sign*out,zz=i===2?z+out:z
        box(horn,'fold_'+i+'_'+j,[xx-w/2,33+up,zz-w/2],[w,1.4,w],i===1?'accent':i===2?'green':'main')
      }
      const tipX=i===2?0:x+sign*3.6,tipZ=i===2?z+3.6:z
      box(horn,'bell_'+i,[tipX-.55,32.9,tipZ-.55],[1.1,1.1,1.1],'gold')
      cycle(horn,'rotation',t=>[1.4*Math.sin((t+i*.13)*Math.PI*2),0,2*Math.sin((t+i*.13)*Math.PI*2)])
    }
  }else if(index===4){
    rounded(k,'starry_brim',root,-6,32,-5.6,12,.45,11.2,'main',1.6)
    const crown=group('crooked_cone',root,[0,32.3,0])
    const tiers=[[0,32.3,7.7,1.5],[.2,33.8,6.6,1.5],[.5,35.3,5.4,1.5],[.9,36.8,4.2,1.5],[1.5,38.3,3,1.3],[2.3,39.6,1.8,1.2],[3,40.5,1,1]]
    for(const[i,[x,y,w,h]]of tiers.entries())rounded(k,'cone_'+i,crown,x-w/2,y,-w/2,w,h,w,'main',Math.min(.6,w*.2))
    rounded(k,'gold_band',root,-3.95,32.5,-3.95,7.9,.8,7.9,'accent')
    for(const[x,y,w]of[[-1.6,35,1.1],[1.2,37.7,.8],[-1.2,38.3,.6],[2.3,34.4,.65]]){
      box(crown,'star_h_'+y,[x-w/2,y,-(y>37?1.9:3.3)],[w,.25,.16],'accent')
      box(crown,'star_v_'+y,[x-.12,y-w/2+.12,-(y>37?1.9:3.3)],[.25,w,.16],'accent')
    }
    box(root,'gem_setting',[-.7,32.6,-4.12],[1.4,1,.25],'gold');box(root,'gem',[-.4,32.75,-4.3],[.8,.65,.25],'pink')
  }else if(index===5){
    for(const sign of[-1,1]){
      box(root,'front_back_band_'+sign,[-4.4,31.8,sign*4.15-.25],[8.8,.9,.5],'metal')
      box(root,'side_band_'+sign,[sign*4.15-.25,31.8,-4.2],[.5,.9,8.4],'metal')
    }
    for(let i=0;i<5;i++){
      const x=-3.6+i*1.8,h=i===2?3.2:i%2?1.8:2.5
      box(root,'spire_base_'+i,[x-.45,32.7,-4.4],[.9,h-.5,.6],'metal')
      box(root,'spire_point_'+i,[x-.27,32.2+h,-4.3],[.54,.6,.45],'accent',{rotation:[0,0,45]})
      box(root,'ruby_'+i,[x-.3,32.5,-4.55],[.6,i===2?1.3:.7,.2],'soft')
      if(i===2)box(root,'ruby_glint',[x-.2,33.3,-4.68],[.2,.2,.1],'white')
    }
    for(const sign of[-1,1])for(let i=0;i<3;i++)box(root,'side_spire_'+sign+'_'+i,[sign*4.15-.2,32.7,-2.5+i*2.5],[.4,1.7,.8],'metal')
  }else if(index===7){
    rounded(k,'padded_band',root,-4.7,32.05,-.8,9.4,.6,1.6,'accent',.3)
    for(const sign of[-1,1]){
      box(root,'band_side_'+sign,[sign*4.5-.3,29,-.7],[.6,3.4,1.4],'main')
      rounded(k,'ear_cushion_'+sign,root,sign*4.65-.55,27.6,-1.7,1.1,3.8,3.4,'main',.3)
      rounded(k,'outer_cup_'+sign,root,sign*5.2-.35,28,-1.4,.7,3,2.8,'accent',.25)
      box(root,'cup_badge_'+sign,[sign*5.58-.08,28.8,-.6],[.16,1.3,1.2],'soft')
    }
    box(root,'mic_boom',[4.8,27,-4],[.35,.35,4],'main',{rotation:[0,15,0]})
    rounded(k,'mic_foam',root,3.3,26.6,-4.8,1.6,.8,.9,'dark',.2)
  }else{
    const straw=index===6,cowboy=index===8,fedora=index===9,top=index===10
    const w=straw?13.5:cowboy?12:10.7,d=straw?12:cowboy?10.3:9.8
    rounded(k,'brim',root,-w/2,31.9,-d/2,w,.45,d,'main',1.6)
    if(cowboy)for(const sign of[-1,1])box(root,'curled_brim_'+sign,[sign*5.8-.7,32,-4.2],[1.4,.45,8.4],'main',{pivot:[sign*5.1,32,0],rotation:[0,0,sign*26]})
    const crown=group('crown',root,[0,32.3,0])
    rounded(k,'crown_base',crown,-3.8,32.3,-3.65,7.6,top?6.8:straw?2.4:2.8,7.3,'main')
    rounded(k,'ribbon',root,-3.9,32.5,-3.75,7.8,.9,7.5,'soft')
    if(top){rounded(k,'flared_top',crown,-4.05,38.6,-3.9,8.1,.7,7.8,'main');rounded(k,'top_rim',crown,-3.8,39.3,-3.65,7.6,.3,7.3,'accent')}
    if(fedora||cowboy){
      for(const sign of[-1,1])box(crown,'crease_ridge_'+sign,[sign*2.1-.7,35,-2.6],[1.4,.65,5.3],'main',{rotation:[0,0,-sign*12]})
      box(crown,'crease_shadow',[-.5,35.05,-2.2],[1,.2,4.2],'dark')
    }
    if(straw)for(let i=0;i<11;i++)box(root,'woven_edge_'+i,[-5.7+i*1.1,32.31,-5.1],[.13,.07,10.2],'soft')
    if(!straw){box(root,'band_pin',[2.2,32.6,-3.88],[1.1,.75,.22],'gold');box(root,'pin_center',[2.5,32.8,-4.02],[.5,.35,.15],'accent')}
  }
  return k.finish()
}
