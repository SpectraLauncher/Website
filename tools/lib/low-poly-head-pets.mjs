const light={up:255,north:240,south:222,east:202,west:218,down:162}
const furPixels=['eedccdde','fedbbcef','ffedccdf','edccbbde','dccbbccd','ccbddccb','bbccddcb','aacbbcab']
const gray=n=>'#'+Math.round(Math.max(0,Math.min(255,n))).toString(16).padStart(2,'0').repeat(3)

export function pixelKit(k){
  let x=0,y=64,row=0
  const block=(parent,name,origin,size,material,paint=()=>null,options={})=>{
    k.box(parent,name,origin,size,material,options)
    const cube=k.m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name===name)
    const[w,h,d]=size.map(n=>Math.max(1,Math.round(n*2)))
    cube.uv={}
    for(const[face,width,height]of[['north',w,h],['south',w,h],['east',d,h],['west',d,h],['up',w,d],['down',w,d]]){
      if(x+width>128){x=0;y+=row;row=0}
      if(y+height>128)throw new Error('Pet pixel atlas is full: '+name)
      const left=x,top=y;x+=width;row=Math.max(row,height)
      cube.uv[face]={uv:[left,top],uv_size:[width,height]}
      const fixed={gold:'#d6a957',white:'#eee8de',dark:'#24242e'}[material]
      k.paintings.push(put=>{for(let v=0;v<height;v++)for(let u=0;u<width;u++){
        const detail=(parseInt(furPixels[Math.min(7,Math.floor(v/height*8))][Math.min(7,Math.floor(u/width*8))],16)-12)*7
        const shade=Math.max(0,Math.min(255,paint(face,u,v,width,height)??light[face]+detail-(v===height-1?12:0)))
        const color=fixed?'#'+fixed.slice(1).match(/../g).map(value=>Math.round(parseInt(value,16)*shade/255).toString(16).padStart(2,'0')).join(''):gray(shade)
        put(left+u,top+v,color)
      }})
    }
    return cube
  }
  return{block}
}

function littleEndy(k){
  const{m,root,group}=k,{block}=pixelKit(k)
  m.channels=[{label:'Shadow',default:'#34313e'},{label:'Eyes',default:'#d391ff'}]
  const body=group('endy',root,[0,32.2,0]),torso=group('endy_torso',body,[0,32.7,0]),head=group('endy_head',torso,[0,34.1,0])
  block(torso,'body',[-.9,32.7,-.55],[1.8,1.6,1.1],'main')
  for(const s of[-1,1]){
    block(body,'leg_'+s,[s*.5-.25,32.2,-1.7],[.5,.5,1.8],'main')
    const arm=group('endy_arm_'+s,torso,[s*1.12,33.85,-.35],[-12,0,s*7])
    block(arm,'arm_'+s,[s*1.12-.25,32.5,-1],[.5,1.4,.7],'main')
  }
  block(head,'head',[-2.2,33.9,-2.2],[4.4,4.4,4.4],'main',(face,u,v,w,h)=>face==='up'&&u>1&&u<w-2&&v>1&&v<h-2?224:null)
  const eyes=group('color_1_eyes',head,[0,36.1,-2.22])
  for(const s of[-1,1])eyes.cubes.push({name:'eye_'+s,origin:[s*1.15-.62,35.7,-2.225],size:[1.24,.8,0],uv:{north:{uv:[0,48],uv_size:[5,3]}}})
  k.paintings.push(put=>{for(let v=0;v<3;v++)for(let u=0;u<5;u++)put(u,48+v,gray(u===2||u===3?255:174),true)})
  return k.finish()
}

function raccoon(k){
  const{m,root,group}=k,{block}=pixelKit(k)
  m.channels=[{label:'Fur',default:'#a59480'},{label:'Face & paws',default:'#e5dfd1'}]
  const animal=group('raccoon',root,[0,32.2,0]),torso=group('raccoon_torso',animal,[0,32.6,1]),head=group('raccoon_head',torso,[0,36.3,-.6])
  const fur=(face,u,v,w,h)=>face==='up'&&u>1&&u<w-2?232:face==='north'||face==='south'?light[face]-(v>h*.55?18:0)-(u===0||u===w-1?12:0):null
  block(torso,'body',[-1.65,32.6,-.3],[3.3,3.35,2.9],'main',fur)
  for(const s of[-1,1]){
    block(animal,'front_paw_'+s,[s*.95-.5,32.2,-1],[1,2,1.2],'soft',(face,u,v)=>v===1&&u%2===0?182:null)
    block(animal,'hind_paw_'+s,[s*1.35-.6,32.2,.3],[1.2,.7,1.8],'soft')
  }
  const face=(side,u,v,w,h)=>{
    if(side==='north'){
      if(v>=2&&v<=4&&(u<=3||u>=w-4))return v===2&&(u===2||u===w-3)?245:43
      if(v===0&&u>=3&&u<=w-4)return 207
      if(v===h-1)return 208
    }
    if((side==='east'||side==='west')&&v>=2&&v<=4&&u>Math.floor(w*.5))return 68
    return null
  }
  block(head,'face',[-2.35,35,-2.4],[4.7,3.25,3.7],'soft',face)
  block(head,'muzzle',[-.95,34.95,-3.05],[1.9,.95,1],'soft',(side,u,v,w)=>side==='north'&&v===0&&u>=1&&u<w-1?28:null)
  for(const s of[-1,1]){
    const ear=group('pet_'+(s<0?'right':'left')+'_ear',head,[s*1.6,38.1,-.925])
    block(ear,'ear_'+s,[s*1.6-.55,38.1,-1.3],[1.1,1.1,.75],'main',(side,u,v,w,h)=>side==='north'&&u>0&&u<w-1&&v<h-1?235:side==='north'?70:null)
  }
  let parent=animal
  for(let i=0;i<3;i++){
    const z=2.3+i*1.45,width=1.8-i*.15,tail=group('tail_'+i,parent,[0,32.95,z],[0,i===0?-70:-25,0])
    block(tail,'tail_segment_'+i,[-width/2,32.2,z-.2],[width,1.5,1.8],'main',(side,u,v)=>Math.floor(((side==='up'||side==='down'?v:side==='east'||side==='west'?u:i*3)+i)/2)%2?65:light[side])
    parent=tail
  }
  return k.finish()
}

function bird(k,duck){
  const{m,root,group}=k,{block}=pixelKit(k)
  m.channels=duck?[{label:'Head',default:'#27705c'},{label:'Feathers',default:'#997250'}]:[{label:'Feathers',default:'#414857'},{label:'Wing markings',default:'#697284'}]
  const animal=group(duck?'duck':'raven',root,[0,32.2,0]),body=group('bird_body',animal,[0,32.4,1]),head=group('bird_head',body,[0,35.1,-1.25])
  const feathers=(side,u,v,w,h)=>['east','west'].includes(side)?light[side]-(Math.floor(v/2)%2&&u<w-1?24:0):side==='south'&&v>h*.5?188:null
  block(body,'body',[-1.45,32.4,-.3],[2.9,2.6,3.8],duck?'soft':'main',feathers)
  block(head,'head',[-1.5,34.3,-2],[3,2.6,2.7],'main',(side,u,v,w)=>{
    if(side==='north'&&v===2&&(u===1||u===w-2))return 4
    if(['east','west'].includes(side)&&v===2&&u===w-2)return 4
    return null
  })
  if(duck)block(head,'neck_ring',[-1.15,34.2,-1.7],[2.3,.35,2.1],'white')
  else{
    const eyes=group('raven_eyes',head,[0,35.7,-2.025])
    for(const s of[-1,1])eyes.cubes.push({name:'raven_eye_'+s,origin:[s*1-.15,35.55,-2.025],size:[.3,.3,0],uv:{north:{uv:[0,56],uv_size:[1,1]}}})
    k.paintings.push(put=>put(0,56,'#c7b475'))
  }
  block(head,'beak',[-(duck?.95:.5),34.5,duck?-3.15:-3.3],[duck?1.9:1,duck?.4:.65,1.5],duck?'gold':'dark',(side,u,v,w,h)=>side==='north'&&v===h-1?151:null)
  for(const s of[-1,1]){
    block(animal,'leg_'+s,[s*.8-.18,32.3,.3],[.36,.55,.4],duck?'gold':'dark')
    block(animal,'foot_'+s,[s*.8-.5,32.2,-.8],[1,.2,1.5],duck?'gold':'dark',(side,u,v)=>side==='up'&&u%2?184:null)
    const wing=group('wing_'+s,body,[s*1.45,34.3,1])
    block(wing,'folded_wing_'+s,[s*1.55-.25,32.95,.05],[.5,1.8,2.6],'soft',feathers)
  }
  const tail=group('bird_tail',body,[0,32.9,3.05],[-18,0,0])
  block(tail,'tail',[-1,32.8,2.7],[2,.45,duck?1.8:2.5],duck?'soft':'main',feathers)
  return k.finish()
}

export function lowPolyHeadPet(k,index){
  k.m.allowOutline=false;k.m.draft=false
  k.m.summary=`An original low-poly ${k.m.title.toLowerCase()} perched on your head, with pixel-painted details and gentle idle motion.`
  if(index===3)return littleEndy(k)
  if(index===8)return raccoon(k)
  if(index===7||index===10)return bird(k,index===10)
  throw new Error('Unknown low-poly head pet')
}
