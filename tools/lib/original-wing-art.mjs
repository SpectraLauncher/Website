const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))

function canvas() {
  const pixels=new Map()
  const set=(x,y,shade,glow=false)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<64&&y<64)pixels.set(y*64+x,{shade:Math.round(clamp(shade,20,255)),glow})}
  const polygon=(points,paint)=>{
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      let inside=false
      for(let i=0,j=points.length-1;i<points.length;j=i++){
        const [ax,ay]=points[i],[bx,by]=points[j]
        if((ay>y+.5)!==(by>y+.5)&&x+.5<(bx-ax)*(y+.5-ay)/(by-ay)+ax)inside=!inside
      }
      if(inside){const value=typeof paint==='function'?paint(x,y):paint;set(x,y,value)}
    }
  }
  const line=(a,b,width,shade,glow=false)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/length,0,1);if(Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)<=width/2)set(x,y,typeof shade==='function'?shade(t):shade,glow)}
  }
  const feather=(a,b,width,brightness=240)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),nx=-dy/length,ny=dx/length
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const t=((x-a[0])*dx+(y-a[1])*dy)/(length*length),cross=(x-a[0])*nx+(y-a[1])*ny
      if(t<0||t>1)continue
      const edge=width*Math.pow(Math.sin(Math.PI*t),.55)*(1-.32*t)
      if(Math.abs(cross)>edge)continue
      const rim=edge-Math.abs(cross)<.7,shaft=Math.abs(cross)<.5
      const relief=brightness-52*t-29*cross/Math.max(1,width)+(shaft?15:0)
      set(x,y,rim?relief-45:relief+((x*11+y*7)%5-2))
    }
  }
  return{pixels,set,polygon,line,feather}
}

function paintWing(index) {
  const c=canvas(),{pixels,set,polygon,line,feather}=c
  if(index===0){
    const quills=[[[34,13],[61,9],3.7],[[31,17],[61,23],4.7],[[28,21],[56,36],4.5],[[24,24],[48,48],4.6],[[20,27],[38,57],4.4],[[15,30],[28,59],4],[[10,31],[18,54],3.8],[[6,31],[9,44],3.2]]
    for(const[a,b,w]of quills)feather(a,b,w,241)
    for(let row=0;row<3;row++)for(let i=0;i<7-row;i++)feather([6+i*4.5,29-i*2.7+row*2.7],[14+i*4.7,31-i*2.5+row*3.4],2.7,248-row*7)
    line([5,31],[17,17],2,238);line([17,17],[36,9],2,245)
  }else if(index===1){
    const lobes=[[[6,32],[42,3],5.5],[[7,32],[59,13],6],[[8,33],[60,31],5.6],[[8,34],[44,47],5.1],[[7,35],[23,58],4.5]]
    for(const[a,b,w]of lobes)feather(a,b,w,245)
    for(let i=0;i<7;i++)feather([5+i*2.6,31-i*.9],[16+i*3.5,29-i*2.1],2.6,225+i*3)
    for(const[x,y]of[[41,8],[51,17],[51,30],[36,43],[20,51]]){set(x,y,255,true);set(x+1,y,239,true)}
  }else if(index===2){
    polygon([[4,32],[19,12],[39,6],[61,17],[51,29],[57,46],[37,39],[29,60],[13,42]],(x,y)=>70+y*.75+Math.sin(x*.2+y*.13)*12)
    for(const[a,b]of[[[5,32],[19,12]],[[19,12],[39,6]],[[39,6],[61,17]],[[19,12],[57,46]],[[19,12],[29,60]],[[19,12],[13,42]]]){line(a,b,3.3,40);line(a,b,1.5,t=>220-t*20)}
    for(const[x,y]of[[43,28],[35,40],[23,43]])for(let yy=-2;yy<=2;yy++)for(let xx=-1;xx<=1;xx++)if((xx+yy)%2)pixels.delete((y+yy)*64+x+xx)
    for(const[x,y]of[[60,16],[57,46],[29,59]])line([x-2,y+2],[x+2,y-2],1.2,252,true)
  }else if(index===3){
    for(const[end,phase]of[[[57,4],0],[[61,27],1],[[44,58],2]]){
      const start=[5,32],dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len
      line(start,end,2.4,92)
      for(let i=1;i<8;i++){
        const q=i/8,p=[start[0]+dx*q,start[1]+dy*q],reach=7.8*Math.sin(q*Math.PI)+2.5
        for(const sign of[-1,1])feather(p,[p[0]+dx/len*5+nx*reach*sign,p[1]+dy/len*5+ny*reach*sign],3.5,222+phase*7+i)
      }
      feather([end[0]-dx/len*10,end[1]-dy/len*10],end,3.8,249)
    }
  }else if(index===4){
    const tips=[[61,3],[61,16],[57,29],[49,42],[38,54],[24,60]]
    for(let i=0;i<tips.length;i++){
      const a=[8+i*.8,29+i*.9],b=tips[i]
      feather(a,b,4.2,236)
      line(a,b,.7,252)
    }
    for(let i=0;i<7;i++)feather([5+i*2,29],[18+i*3,19+i*.4],3.7,218+i*4)
    polygon([[3,31],[7,24],[26,15],[30,20],[10,33]],170)
    line([5,30],[27,18],1.5,253)
    for(let i=0;i<5;i++){line([9+i*3.4,28-i*1.6],[12+i*3.4,28-i*1.6],1,110);set(11+i*3.4,27-i*1.6,255)}
  }else if(index===6){
    polygon([[4,31],[17,11],[37,3],[56,11],[62,29],[53,48],[40,62],[34,42],[17,36]],(x,y)=>42+1.25*(64-y)+Math.sin(x*.33)*9)
    const ribs=[[[5,31],[17,11]],[[17,11],[37,3]],[[37,3],[56,11]],[[56,11],[62,29]],[[62,29],[53,48]],[[53,48],[40,62]],[[17,11],[34,42]],[[37,3],[40,62]]]
    for(const[a,b]of ribs){line(a,b,3.6,22);line(a,b,1.5,202)}
    for(let i=0;i<42;i++){const x=17+(i*19)%40,y=13+(i*13)%41;if(pixels.has(y*64+x)&&pixels.get(y*64+x).shade<160){set(x,y,155,true);if(i%3===0)set(x,y+1,174,true)}}
  }else if(index===7){
    polygon([[4,32],[17,13],[38,2],[57,9],[62,23],[49,34],[31,35],[48,45],[40,59],[23,61],[11,44]],(x,y)=>90+Math.sin(x*.13+y*.22)*28+y*.55)
    for(const[a,b]of[[[5,32],[17,13]],[[17,13],[38,2]],[[38,2],[57,9]],[[57,9],[62,23]],[[62,23],[49,34]],[[49,34],[31,35]],[[31,35],[48,45]],[[48,45],[40,59]],[[40,59],[23,61]],[[23,61],[11,44]],[[11,44],[5,32]],[[5,32],[54,13]],[[5,32],[43,26]],[[8,34],[36,50]]])line(a,b,2,43)
    for(const[cx,cy]of[[41,19],[29,48]])for(let y=cy-5;y<=cy+5;y++)for(let x=cx-5;x<=cx+5;x++){const r=Math.hypot(x-cx,y-cy);if(r<4.2)set(x,y,r<1.6?235:r<2.8?66:187,r<1.6)}
    for(let i=0;i<7;i++){const x=26+i*4,y=6+i*.4;if(pixels.has(Math.round(y)*64+x))set(x,y,238,true)}
  }
  return pixels
}

function artPanels(k,index) {
  const {m,root,group,cycle,paintings}=k,width=[22,17,22,22,23,22,24,22][index],height=[27,26,27,25,29,27,30,28][index],baseY=20.5-height/2
  m.allowOutline=false;m.channels[0].label='Upper wings';m.channels[1].label='Wing tips'
  const pixels=paintWing(index)
  paintings.push(put=>{for(const[pos,{shade,glow}]of pixels){const hex='#'+shade.toString(16).padStart(2,'0').repeat(3);put(pos%64,64+Math.floor(pos/64),hex,glow)}})
  for(const sign of[-1,1]){
    const wing=group('wing_'+sign,root,[sign*2,20.5,3.8]),outer=group('outer_wing_'+sign,wing,[sign*(2+width/2),20.5,3.8])
    for(let col=0;col<2;col++)for(let row=0;row<2;row++){
      const parent=col?outer:wing,bone=m.bone(`color_${row}_${parent.name}_${row}`,parent.name,[...parent.pivot])
      const x=sign>0?2+col*width/2:-2-(col+1)*width/2,y=baseY+(1-row)*height/2
      const uv=sign>0?[col*32,64+row*32]:[(col+1)*32,64+row*32],uvSize=[sign*32,32]
      bone.cubes.push({name:`wing_panel_${sign}_${col}_${row}`,origin:[x,y,3.8],size:[width/2,height/2,0],uv:{north:{uv,uv_size:uvSize},south:{uv:[uv[0]+uvSize[0],uv[1]],uv_size:[-uvSize[0],uvSize[1]]}}})
    }
    cycle(wing,'rotation',t=>[1.2*Math.sin(t*Math.PI*2),sign*(10+9*Math.sin(t*Math.PI*2)),0])
    cycle(outer,'rotation',t=>[0,sign*4*Math.sin((t-.08)*Math.PI*2),0])
  }
  return k.finish()
}

function mech(k) {
  const{root,group,box,cycle}=k
  k.m.channels[0].label='Frame';k.m.channels[1].label='Energy'
  for(const sign of[-1,1]){
    const wing=group('mechanical_wing_'+sign,root,[sign*2.5,20,3.7],[0,sign*6,0])
    box(wing,'mount_'+sign,[sign*3-.8,18.3,2.9],[1.6,4,2],'metal')
    const arm=group('upper_arm_'+sign,wing,[sign*3,21,3.7],[0,0,sign*18])
    box(arm,'support_'+sign,[sign<0?-11:3,20.3,3],[8,1.5,1.4],'metal')
    box(arm,'support_light_'+sign,[sign<0?-10.6:3.4,20.8,4.42],[7.2,.35,.15],'glow')
    const elbow=group('elbow_'+sign,arm,[sign*11,21,3.7])
    box(elbow,'joint_'+sign,[sign*11-1.1,19.9,2.7],[2.2,2.2,2],'accent')
    for(let i=0;i<3;i++){
      const finger=group('finger_'+sign+'_'+i,elbow,[sign*11,21,3.7],[0,0,sign*(i*24-18)])
      box(finger,'finger_housing_'+sign+'_'+i,[sign<0?-18:11,20.35,3.05],[7,1.3,1.3],'metal')
      const tip=group('finger_tip_'+sign+'_'+i,finger,[sign*18,21,3.7],[0,0,sign*(18+i*5)])
      box(tip,'tip_housing_'+sign+'_'+i,[sign<0?-24:18,20.55,3.3],[6,.9,.8],'main')
      box(tip,'plasma_blade_'+sign+'_'+i,[sign<0?-26.5:18.3,20.8,4.12],[8.2,.35,.12],'glow')
      box(tip,'tip_fin_'+sign+'_'+i,[sign<0?-25.6:24.6,20.45,3.1],[1,.95,1.2],'accent')
      cycle(tip,'rotation',t=>[0,sign*3*Math.sin((t-i*.06)*Math.PI*2),0])
    }
    cycle(wing,'rotation',t=>[0,sign*8*Math.sin(t*Math.PI*2),0]);cycle(elbow,'rotation',t=>[0,0,sign*2.5*Math.sin((t-.1)*Math.PI*2)])
  }
  return k.finish()
}

export function referenceBasedWing(k,index) {return index===5?mech(k):artPanels(k,index)}
