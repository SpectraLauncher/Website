const duration=16
const pulse=(time,at,width)=>Math.abs(time-at)<width/2?(1+Math.cos((time-at)*Math.PI*2/width))/2:0
const wave=(time,period=4)=>Math.sin(time*Math.PI*2/period)
const look=time=>{
  const keys=[[0,0],[1.8,0],[3,7],[4.2,7],[5.8,0],[8.6,0],[10,-6],[11.3,-6],[12.8,0],[16,0]]
  for(let i=1;i<keys.length;i++)if(time<=keys[i][0]){
    const[a,x]=keys[i-1],[b,y]=keys[i],t=(time-a)/(b-a),ease=t*t*(3-2*t)
    return x+(y-x)*ease
  }
  return 0
}

export function headPetIdle(model){
  model.length=duration;model.tracks={}
  const kind=model.id.replace('original_','')
  const profile={
    baby_chicken:{gaze:1,nod:.8,breath:.011,wing:7},
    axolotl:{gaze:.45,nod:.4,breath:.007,tail:5,tailPeriod:4},
    cat:{gaze:.85,nod:.5,breath:.008,tail:2.5,tailPeriod:8,ear:6.1},
    baby_fox:{gaze:1,nod:.6,breath:.008,tail:2.4,tailPeriod:8,ear:7.2},
    baby_wolf:{gaze:-1.05,nod:.9,breath:.012,tail:6,tailPeriod:2,ear:5.3},
    raccoon:{gaze:.75,nod:.65,breath:.01,tail:2.2,tailPeriod:8,ear:9.2},
    little_endy:{gaze:1.15,nod:.4,breath:.006},
    little_spider:{gaze:.55,nod:.3},
    raven:{gaze:-1.2,nod:.8,breath:.009,wing:10},
    duck:{gaze:.8,nod:.7,breath:.013,wing:5},
  }[kind]??{}
  const find=name=>model.bones.find(bone=>bone.name===name)
  const track=(name,channel,value,step=.1,extra=[])=>{
    const bone=find(name)
    if(!bone)return
    const times=[...new Set([...Array.from({length:Math.round(duration/step)+1},(_,i)=>Math.min(duration,i*step)),...extra])].sort((a,b)=>a-b)
    model.animate(bone,channel,times.map(time=>[time,value(time)]))
  }
  const bird=kind==='raven'||kind==='duck'||kind==='baby_chicken'
  const head=find('pet_head')?'pet_head':find('chick_body')?'chick_body':find('endy_head')?'endy_head':find('raccoon_head')?'raccoon_head':'bird_head'
  track(head,'rotation',t=>[(profile.nod??.65)*wave(t)+(bird?-3.5*pulse(t,7.3,1.5):1.8*pulse(t,7.8,2)),look(t)*(profile.gaze??1),.7*pulse(t,10.6,2.8)])
  if(kind==='axolotl')track(head,'position',t=>[0,.03*wave(t)**2+.11*pulse(t,7.8,2)+.03*pulse(t,10.6,2.8),0])
  const body=find('pet_body')?'pet_body':find('endy_torso')?'endy_torso':find('raccoon_torso')?'raccoon_torso':find('bird_body')?'bird_body':null
  if(body)track(body,'scale',t=>[1+.003*wave(t),1+(profile.breath??.009)*wave(t),1+.003*wave(t)],.2)
  if(kind==='baby_chicken')track('chick_body','scale',t=>[1+.004*wave(t),1+profile.breath*wave(t),1+.004*wave(t)],.2)
  for(const name of['pet_tail','pet_tail1','tail_0','bird_tail'])track(name,'rotation',t=>{
    const sway=(profile.tail??2)*wave(t,profile.tailPeriod??8)+1.5*pulse(t,9.5,2)
    return kind==='cat'?[0,0,sway]:[0,sway,0]
  })
  for(const[side,sign]of[['left',-1],['right',1]]){
    const ear=profile.ear??6.1
    track('pet_'+side+'_ear','rotation',t=>[0,sign*2*pulse(t,ear,.6),sign*(6*pulse(t,ear,.6)-3*pulse(t,ear+.55,.5))],.1,[ear-.3,ear,ear+.3,ear+.55,ear+.8])
    track('pet_'+side+'_gills','rotation',t=>[0,sign*(2*wave(t,4)+4*pulse(t,7.8,2)),0])
    for(const wing of['wing_'+sign,'chick_'+side+'_wing'])track(wing,'rotation',t=>[0,0,sign*(.7*wave(t)+(profile.wing??8)*pulse(t,8.2,1.2))])
    track('endy_arm_'+sign,'rotation',t=>[.7*wave(t),0,sign*1.2*pulse(t,7.8,2)])
  }
  track('pet_top_gills','rotation',t=>[1.8*wave(t,4),0,0])
  track('pet_body1','scale',t=>[1+.006*wave(t),1+.01*wave(t),1+.006*wave(t)],.2)
  if(kind==='little_spider')for(const[side,sign]of[['left',1],['right',-1]]){
    track('pet_'+side+'_front_leg','rotation',t=>[0,sign*1.8*pulse(t,side==='left'?7.2:11.2,1.4),0])
    track('spider_palp_'+side,'rotation',t=>[.3*wave(t),sign*1.6*pulse(t,7.8,1.6),0])
  }
  track('pet_slime_anchor','scale',t=>{
    const breath=.012*wave(t),settle=.045*pulse(t,7.6,1.8)
    return[1+breath+settle,1-breath-settle,1+breath+settle]
  },.1)
  if(kind==='baby_sulfur_cube')track('pet_core','rotation',t=>[0,2.5*wave(t,8),0])
  const blinks=[3.35,11.1],blinkTimes=[0,duration,...blinks.flatMap(t=>[t-.13,t-.04,t,t+.04,t+.13])]
  for(const name of['color_1_eyes','raven_eyes','pet_left_eye','pet_right_eye','color_2_spider_eyes','color_2_spider_upper_eyes']){
    const bone=find(name)
    if(!bone)continue
    if(name.startsWith('pet_')){const cube=bone.cubes[0];bone.pivot=cube.origin.map((n,i)=>n+cube.size[i]/2)}
    track(name,'scale',t=>[1,1-.94*Math.max(...blinks.map(at=>pulse(t,at,.26))),1],duration,blinkTimes)
  }
}
