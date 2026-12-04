const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*Math.max(0,Math.min(1,t))))

export function particlePixel(shape,x,y,color='#bea3db'){
  const dx=x-15.5,dy=y-15.5,r=Math.hypot(dx,dy),p=(color,a=255)=>[...color,a]
  if(shape==='soul'){
    const body=(dx/8.2)**2+((y-11)/8.5)**2<1,tail=y>=12&&y<29&&Math.abs(dx-Math.sin(y*.45)*2)<(29-y)*.34
    if((body||tail)&&!((y===10||y===11)&&(x>=11&&x<=13||x>=18&&x<=20)))return p(mix([72,137,156],[213,249,230],1-r/15),Math.round(220+(1-r/20)*35))
  }else if(shape==='snow'){
    const angle=Math.atan2(dy,dx),arm=Math.abs(Math.sin(angle*3))*r
    if(r<12&&(arm<.8||r>5&&Math.abs((r%5)-2.5)<.65&&arm<3))return p([222,242,255],r>10?190:255)
  }else if(shape==='firefly'){
    if(r<9)return p(mix([153,171,66],[255,252,174],1-r/9),Math.round(140*(1-r/9)))
    if(Math.abs(dx)<2&&Math.abs(dy)<5)return p(y<15?[61,68,43]:[244,245,145])
    if(Math.hypot(Math.abs(dx)-4,dy+2)<3)return p([216,227,196],160)
  }else if(shape==='flower'){
    const petal=Math.cos(Math.atan2(dy,dx)*5)*2.8+7.5
    if(r<petal)return p(r<2.1?[248,219,143]:mix([217,125,164],[255,222,230],1-r/12))
  }else if(shape==='petal'){
    const a=dx*.8+dy*.6,b=dy*.8-dx*.6
    if(a*a/95+b*b/28<1&&!(a>6&&Math.abs(b)<1.5))return p(mix([212,127,155],[255,225,230],(10-a)/20))
  }else if(shape==='rune'){
    const ring=r>8.5&&r<9.5,strokes=Math.abs(dx)<1&&Math.abs(dy)<7||Math.abs(dy+3)<1&&Math.abs(dx)<5||Math.abs(dx-dy)<.8&&dy>0&&dy<6
    if(ring||strokes)return p(ring?[136,100,191]:[231,206,255])
    if(r>10&&r<12&&Math.abs(Math.sin(Math.atan2(dy,dx)*4))<.2)return p([191,157,221])
  }else if(shape==='void'){
    const edge=7+Math.sin(Math.atan2(dy,dx)*6)*3
    if(r<edge)return p(mix([48,31,75],[156,115,191],r/edge),Math.round(255-r*5))
    if(r<13&&r>11&&x%3===0)return p([170,137,215],150)
  }else if(shape==='bolt'){
    const center=y<15?20-y*.42:25-y*.53,d=Math.abs(x-center)
    if(y>2&&y<29&&d<2.5)return p(d<1?[245,251,255]:[115,180,228])
    if(y>8&&y<20&&Math.abs(x-(26-y*.95))<1)return p([192,224,255])
  }else if(shape==='flame'){
    const center=15.5+Math.sin(y*.4)*2,width=(y-3)*.29
    if(y>4&&y<29&&Math.abs(x-center)<width)return p(mix([221,82,63],[255,237,164],Math.max(0,(y-10)/20)),y>26?210:255)
    if(y>9&&y<24&&Math.abs(x-(7+Math.sin(y*.5)))<(y-9)*.13)return p([246,143,80])
  }else if(shape==='drop'){
    const width=y<15?(y-3)*.55:7.8-(y-16)*.35
    if(y>3&&y<29&&Math.abs(dx)<width)return p(mix([82,108,49],[175,194,103],1-Math.hypot(dx+3,y-17)/17))
  }else if(shape==='bubble'){
    if(r>9&&r<11)return p(mix([76,144,191],[200,241,253],1-(dx+dy+20)/40),210)
    if(Math.hypot(dx+5,dy+6)<2)return p([234,251,255],245)
    if(r<9)return p([113,191,211],24)
  }else{
    const big=shape==='star',cross=Math.abs(dx)*Math.abs(dy)<(big?9:4)
    const base=color.match(/\w\w/g).map(value=>parseInt(value,16))
    if(r<(big?11:7)&&cross)return p(mix(base,[255,246,244],1-r/14),Math.round(255-r*6))
  }
  return[0,0,0,0]
}

export function beeAura(k){
  const{m,root,group,box,cycle}=k
  m.category=m.slot='aura';m.channels=[{label:'Honey',default:'#e3c16b'},{label:'Pollen',default:'#ede3a3'}];m.allowOutline=false
  const orbit=group('bee_orbit',root,[0,16,0]);m.animate(orbit,'rotation',[[0,[0,0,0]],[5,[0,360,0]]])
  for(let i=0;i<4;i++){
    const a=i/4*Math.PI*2,x=Math.cos(a)*11.5,z=Math.sin(a)*11.5,y=11+i*3.3,bee=group('bee_'+i,orbit,[x,y,z],[0,-a*180/Math.PI,0])
    box(bee,'honey_body_'+i,[x-1.2,y-.8,z-1.4],[2.4,1.8,3],'main')
    for(let stripe=0;stripe<2;stripe++)box(bee,'stripe_'+i+'_'+stripe,[x-1.23,y-.83,z-.35+stripe*1.1],[2.46,1.86,.42],'dark')
    for(const sign of[-1,1]){
      box(bee,'eye_'+i+'_'+sign,[x+sign*.7-.25,y+.03,z-1.55],[.5,.55,.18],'eyes')
      box(bee,'antenna_'+i+'_'+sign,[x+sign*.65-.1,y+.8,z-1.05],[.2,.9,.2],'dark',{rotation:[0,0,-sign*18]})
      const wing=group('bee_wing_'+i+'_'+sign,bee,[x+sign*.7,y+1,z+.1])
      box(wing,'wing_'+i+'_'+sign,[x+(sign<0?-2.8:.7),y+.95,z-.9],[2.1,.12,2.1],'white')
      cycle(wing,'rotation',t=>[0,0,sign*23*Math.sin(t*Math.PI*40)])
      for(const q of[0,1])box(bee,'leg_'+i+'_'+sign+'_'+q,[x+sign*.85-.1,y-1.25,z+q],[.2,.6,.2],'dark')
    }
    box(bee,'stinger_'+i,[x-.15,y-.1,z+1.6],[.3,.3,.7],'dark')
    const pollen=group('pollen_'+i,bee,[x,y-1.8,z+.5]);box(pollen,'pollen_mote_'+i,[x-.2,y-2,z+.5],[.4,.4,.4],'glow')
    cycle(bee,'position',t=>[0,.65*Math.sin((t+i*.17)*Math.PI*2),0]);cycle(pollen,'scale',t=>{const s=.7+.3*Math.sin((t+i*.2)*Math.PI*4);return[s,s,s]})
  }
  return k.finish()
}
