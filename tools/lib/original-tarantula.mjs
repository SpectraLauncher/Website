import {pixelKit} from './low-poly-head-pets.mjs'

function beamFrame(a,b,width,depth){
  const d=b.map((value,i)=>value-a[i]),length=Math.hypot(...d),p=a.map((value,i)=>(value+b[i])/2)
  const rx=Math.atan2(d[2],Math.hypot(d[0],d[1])),rz=Math.atan2(-d[0],-d[1]),height=length+.12
  const floor=p[1]-Math.abs(Math.sin(rz))*width/2-Math.abs(Math.cos(rz)*Math.cos(rx))*height/2-Math.abs(Math.cos(rz)*Math.sin(rx))*depth/2
  return{origin:[p[0]-width/2,p[1]-height/2,p[2]-depth/2],size:[width,height,depth],pivot:p,rotation:[rx*180/Math.PI,0,rz*180/Math.PI],floor}
}

export function tarantulaPet(k){
  const{m,root,group}=k,{block}=pixelKit(k)
  m.channels=[{label:'Fur',default:'#46384f'},{label:'Legs & palps',default:'#5b4865'},{label:'Eyes',default:'#da202b'}]
  m.allowOutline=false;m.draft=false
  m.summary='A chunky little tarantula resting on your head, with tufted fur, six bent legs, two front palps and four luminous eyes.'
  const animal=group('spider',root,[0,32.2,0]),body=group('spider_body',animal,[0,33.1,.5])
  const abdomen=group('pet_body1',body,[0,34.3,1.7]),head=group('pet_head',body,[0,34.1,-1.1])
  const fur=(face,u,v,w,h)=>{
    if(face==='up')return(u+v*2)%5===0&&v>0?170:232
    if(v===h-1)return 142
    if(v===0)return 223
    return(u+v*3)%7<2?164:null
  }
  block(abdomen,'abdomen',[-2.3,32.9,-.1],[4.6,3,3.8],'main',fur)
  block(head,'tarantula_face',[-2.1,32.85,-2.5],[4.2,2.6,2.5],'main',fur)
  for(const s of[-1,1]){
    const side=s<0?'right':'left',palp=group('spider_palp_'+side,head,[s*1.25,33.5,-2.2],[0,s*7,s*3])
    block(palp,'front_palp_'+side,[s*1.25-.6,32.45,-3.6],[1.2,1.35,1.5],'soft',fur)
    for(const[index,[z,spread]]of[[-1.35,-.65],[.25,0],[1.85,.55]].entries()){
      const label=['front','middle','hind'][index],hip=[s*1.8,33.6,z],knee=[s*3.0,33.3,z+spread],foot=[s*3.45,32.55,z+spread*1.35]
      for(let n=0;n<12;n++)foot[1]+=32.2-beamFrame(knee,foot,.9,1).floor
      const leg=group('pet_'+side+'_'+label+'_leg',animal,hip),joint=group('spider_'+side+'_'+label+'_knee',leg,knee)
      for(const[parent,name,a,b,w,d]of[[leg,'upper',hip,knee,1.05,1.1],[joint,'lower',knee,foot,.9,1]]){
        const frame=beamFrame(a,b,w,d)
        block(parent,side+'_'+label+'_'+name,frame.origin,frame.size,'soft',fur,{pivot:frame.pivot,rotation:frame.rotation})
      }
    }
  }
  const backFur=group('color_0_back_tufts',abdomen,[0,35.9,1.7])
  for(const s of[-1,1])backFur.cubes.push({name:'back_fuzz_'+s,origin:[s*1.2,35.8,.4],size:[0,.55,2.8],uv:{east:{uv:[0,40],uv_size:[8,3]}}})
  const fringe=group('color_0_head_tufts',head,[0,35.45,-1.7])
  fringe.cubes.push({name:'head_fuzz',origin:[-1.95,35.35,-1.7],size:[3.9,.45,0],uv:{north:{uv:[8,40],uv_size:[10,3]}}})
  k.paintings.push(put=>{
    for(const[left,width]of[[0,8],[8,10]])for(let y=0;y<3;y++)for(let x=0;x<width;x++){
      const visible=y===2||y===1&&x%3!==0||y===0&&x%4===1
      put(left+x,40+y,visible?(y===0?'#e7e7e7':y===1?'#c5c5c5':'#a3a3a3'):'#00000000')
    }
    for(let y=0;y<6;y++)for(let x=0;x<8;x++){
      const corner=(x===0||x===7)&&(y===0||y===5),shine=x<=2&&y<=1
      const value=shine?255:Math.round(235-y*12-Math.abs(x-3.5)*7),hex=value.toString(16).padStart(2,'0')
      put(x,48+y,corner?'#00000000':'#'+hex.repeat(3),!corner)
    }
  })
  const eyes=group('color_2_spider_eyes',head,[0,34.55,-2.53]),smallEyes=group('color_2_spider_upper_eyes',head,[0,35.12,-2.53])
  for(const s of[-1,1]){
    eyes.cubes.push({name:'large_eye_'+s,origin:[s*.82-.55,34.15,-2.53],size:[1.1,.8,0],uv:{north:{uv:[0,48],uv_size:[8,6]}}})
    smallEyes.cubes.push({name:'small_eye_'+s,origin:[s*1.68-.18,34.94,-2.53],size:[.36,.36,0],uv:{north:{uv:[0,48],uv_size:[8,6]}}})
  }
  return k.finish()
}
