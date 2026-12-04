const light={up:255,north:240,south:222,east:202,west:218,down:162}
const furPixels=['eedccdde','fedbbcef','ffedccdf','edccbbde','dccbbccd','ccbddccb','bbccddcb','aacbbcab']
const gray=n=>'#'+Math.round(Math.max(0,Math.min(255,n))).toString(16).padStart(2,'0').repeat(3)

function pixelKit(k){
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
  const{m,root,group,cycle}=k,{block}=pixelKit(k)
  m.channels=[{label:'Shadow',default:'#34313e'},{label:'Beanie',default:'#b4384a'},{label:'Eyes',default:'#d391ff'}]
  const body=group('endy',root,[0,32.2,0]),head=group('endy_head',body,[0,34.4,0])
  block(body,'body',[-.9,33,-.55],[1.8,1.8,1.1],'main')
  for(const s of[-1,1]){
    block(body,'leg_'+s,[s*.5-.25,32.2,-.4],[.5,1.5,.7],'main')
    block(body,'arm_'+s,[s*1.35-.25,32.4,-.4],[.5,2,.7],'main')
  }
  block(head,'head',[-2.2,34.2,-2.2],[4.4,4.4,4.4],'main',(face,u,v,w,h)=>face==='up'&&u>1&&u<w-2&&v>1&&v<h-2?224:null)
  const knit=(face,u,v,w,h)=>face==='up'?232:(u%3===0?173:230)-(v===h-1?22:0)
  block(head,'beanie_crown',[-2.3,38.5,-2.3],[4.6,.85,4.6],'soft',knit)
  block(head,'beanie_cuff',[-2.4,38.35,-2.4],[4.8,.45,4.8],'soft',knit)
  const eyes=group('color_2_eyes',head,[0,36.3,-2.22])
  for(const s of[-1,1])eyes.cubes.push({name:'eye_'+s,origin:[s*1.15-.62,36,-2.225],size:[1.24,.8,0],uv:{north:{uv:[0,48],uv_size:[5,3]}}})
  k.paintings.push(put=>{for(let v=0;v<3;v++)for(let u=0;u<5;u++)put(u,48+v,gray(u===2||u===3?255:174),true)})
  cycle(head,'rotation',t=>[.5*Math.sin(t*Math.PI*2),3*Math.sin(t*Math.PI*2),0])
  return k.finish()
}

function raccoon(k){
  const{m,root,group,cycle}=k,{block}=pixelKit(k)
  m.channels=[{label:'Fur',default:'#a59480'},{label:'Face & paws',default:'#e5dfd1'}]
  const animal=group('raccoon',root,[0,32.2,0]),head=group('raccoon_head',animal,[0,35.6,-1.45])
  const fur=(face,u,v,w,h)=>face==='up'&&u>1&&u<w-2?232:face==='north'||face==='south'?light[face]-(v>h*.55?18:0)-(u===0||u===w-1?12:0):null
  block(animal,'body',[-1.85,32.85,-.6],[3.7,2.8,4.1],'main',fur)
  for(const s of[-1,1])for(const z of[-1,2.15])block(animal,'paw_'+s+'_'+z,[s*1.23-.5,32.2,z],[1,.85,1.3],'soft',(face,u,v)=>v===1&&u%2===0?182:null)
  const face=(side,u,v,w,h)=>{
    if(side==='north'){
      if(v>=2&&v<=4&&(u<=3||u>=w-4))return v===2&&(u===2||u===w-3)?245:43
      if(v===0&&u>=3&&u<=w-4)return 207
      if(v===h-1)return 208
    }
    if((side==='east'||side==='west')&&v>=2&&v<=4&&u>Math.floor(w*.5))return 68
    return null
  }
  block(head,'face',[-2.35,34.3,-3],[4.7,3.25,3.7],'soft',face)
  block(head,'muzzle',[-.95,34.25,-3.65],[1.9,.95,1],'soft',(side,u,v,w)=>side==='north'&&v===0&&u>=1&&u<w-1?28:null)
  for(const s of[-1,1])block(head,'ear_'+s,[s*1.6-.55,37.4,-1.9],[1.1,1.1,.75],'main',(side,u,v,w,h)=>side==='north'&&u>0&&u<w-1&&v<h-1?235:side==='north'?70:null)
  let parent=animal
  for(let i=0;i<3;i++){
    const z=2.8+i*1.45,width=1.8-i*.15,tail=group('tail_'+i,parent,[0,33.6,z],[0,i===0?-25:-20,0])
    block(tail,'tail_segment_'+i,[-width/2,32.85,z-.2],[width,1.5,1.8],'main',(side,u,v)=>Math.floor(((side==='up'||side==='down'?v:side==='east'||side==='west'?u:i*3)+i)/2)%2?65:light[side])
    if(i===0)cycle(tail,'rotation',t=>[0,3*Math.sin(t*Math.PI*2),0])
    parent=tail
  }
  cycle(head,'rotation',t=>[.6*Math.sin(t*Math.PI*2),2.5*Math.sin(t*Math.PI*2),0])
  return k.finish()
}

function bird(k,duck){
  const{m,root,group,cycle}=k,{block}=pixelKit(k)
  m.channels=duck?[{label:'Head',default:'#27705c'},{label:'Feathers',default:'#997250'}]:[{label:'Feathers',default:'#414857'},{label:'Wing markings',default:'#697284'}]
  const animal=group(duck?'duck':'raven',root,[0,32.2,0]),head=group('bird_head',animal,[0,35.8,-1.25])
  const feathers=(side,u,v,w,h)=>['east','west'].includes(side)?light[side]-(Math.floor(v/2)%2&&u<w-1?24:0):side==='south'&&v>h*.5?188:null
  block(animal,'body',[-1.45,33.1,-.3],[2.9,2.6,3.8],duck?'soft':'main',feathers)
  block(head,'head',[-1.5,35,-2],[3,2.6,2.7],'main',(side,u,v,w)=>{
    if(side==='north'&&v===2&&(u===1||u===w-2))return 4
    if(['east','west'].includes(side)&&v===2&&u===w-2)return 4
    return null
  })
  if(duck)block(head,'neck_ring',[-1.15,34.9,-1.7],[2.3,.35,2.1],'white')
  else{
    const eyes=group('raven_eyes',head,[0,36.3,-2.025])
    for(const s of[-1,1])eyes.cubes.push({name:'raven_eye_'+s,origin:[s*1-.15,36.25,-2.025],size:[.3,.3,0],uv:{north:{uv:[0,56],uv_size:[1,1]}}})
    k.paintings.push(put=>put(0,56,'#c7b475'))
  }
  block(head,'beak',[-(duck?.95:.5),35.2,duck?-3.15:-3.3],[duck?1.9:1,duck?.4:.65,1.5],duck?'gold':'dark',(side,u,v,w,h)=>side==='north'&&v===h-1?151:null)
  for(const s of[-1,1]){
    block(animal,'leg_'+s,[s*.8-.18,32.2,.3],[.36,1.2,.4],duck?'gold':'dark')
    block(animal,'foot_'+s,[s*.8-.5,32.2,-.65],[1,.2,1.5],duck?'gold':'dark',(side,u,v)=>side==='up'&&u%2?184:null)
    const wing=group('wing_'+s,animal,[s*1.45,35,1])
    block(wing,'folded_wing_'+s,[s*1.55-.25,33.65,.05],[.5,1.8,2.6],'soft',feathers)
    cycle(wing,'rotation',t=>[0,0,s*1.8*Math.sin(t*Math.PI*2)])
  }
  const tail=group('bird_tail',animal,[0,33.6,3.05],[-18,0,0])
  block(tail,'tail',[-1,33.5,2.7],[2,.45,duck?1.8:2.5],duck?'soft':'main',feathers)
  cycle(head,'rotation',t=>[.7*Math.sin(t*Math.PI*2),3*Math.sin(t*Math.PI*2),0])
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
