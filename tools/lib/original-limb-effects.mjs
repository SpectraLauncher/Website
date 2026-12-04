const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))

function outerPixel(kind,x,y,frame) {
  const t=frame/8*Math.PI*2,center=7.5+Math.sin(y*.34+t)*1.3
  if(kind==='lightning'){
    const points=[[9+frame%3,2],[5,7],[10-frame%2,12],[4,17],[8,22]]
    for(let i=0;i<points.length-1;i++){const[a,b]=points[i], [c,d]=points[i+1];if(y>=b&&y<=d&&Math.abs(x-(a+(c-a)*(y-b)/(d-b)))<1.6)return Math.abs(x-(a+(c-a)*(y-b)/(d-b)))<.6?255:170}
    return 0
  }
  if(kind==='magic'){
    const ring=(y===8||y===9||y===17||y===18)&&Math.abs(x-center)<5
    const curl=Math.abs(x-center-Math.sin(y*.5+t)*3)<.8&&y>2&&y<22
    return ring?205:curl?150:0
  }
  if(kind==='water'){
    const wave=Math.sin((y/24)*Math.PI*2+t)*3.2
    if(y>3&&y<22&&Math.abs(x-7.5-wave)<1.9)return 200+Math.round(25*Math.sin(y*.4))
    if(y>16&&Math.abs(x-7.5)<5)return 160+y*3
    return 0
  }
  const width=1.1+(y/24)*4.5+Math.sin(y*.8-t)*.65
  const main=y>3&&y<23&&Math.abs(x-center)<width
  const left=y>8&&y<20&&Math.abs(x-(3+Math.sin(y*.5+t)))<(y-7)*.14
  const right=y>6&&y<20&&Math.abs(x-(12+Math.sin(y*.4-t)))<(y-5)*.11
  if(!main&&!left&&!right)return 0
  if(kind==='spirit'&&y>=10&&y<=11&&(x===5||x===10))return 0
  return Math.round(clamp(133+y*4.3-Math.abs(x-center)*8+Math.sin(t+y*.3)*7,110,255))
}

function corePixel(kind,x,y,frame) {
  if(kind==='lightning')return outerPixel(kind,x,Math.round(y*1.5),frame)>230?255:0
  if(kind==='magic')return (x===6&&y>3&&y<12)||(y===5&&x>4&&x<10)||(y===10&&x>4&&x<10)?245:0
  const yy=y*1.5,center=7.5+Math.sin(yy*.34+frame/8*Math.PI*2)*.8
  return y>7&&y<15&&Math.abs(x-center)<(y-6)*.3?255:0
}

export function referenceBasedLimbEffect(k,index,feet=false) {
  const {m,root,group,paintings}=k
  const mixed=!feet&&index===2
  const kind=index===1?'magic':index===3?'lightning':index===4||feet&&index===2?'spirit':'fire'
  const colors=mixed?['#7bcbdc','#e8a56b']:kind==='magic'?['#a67bd5','#ead4fb']:kind==='lightning'?['#78cfe6','#e6f4f6']:kind==='spirit'?['#87bfb0','#e4ede2']:['#efac6b','#fff0d5']
  m.channels=[{label:mixed?'Water':'Energy',default:colors[0]},{label:mixed?'Fire':'Core light',default:colors[1]}]
  m.allowOutline=false;m.length=1
  paintings.push(put=>{
    for(let channel=0;channel<2;channel++)for(let frame=0;frame<8;frame++){
      const ox=frame%4*16,oy=Math.floor(frame/4)*24+channel*48
      for(let y=0;y<24;y++)for(let x=0;x<16;x++){
        const shade=outerPixel(mixed&&channel===0?'water':kind,x,y,frame)
        put(ox+x,oy+y,shade?'#'+shade.toString(16).padStart(2,'0').repeat(3):'#00000000',Boolean(shade))
      }
    }
    for(let frame=0;frame<8;frame++)for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const shade=corePixel(kind,x,y,frame),ox=64+frame%4*16,oy=64+Math.floor(frame/4)*16
      put(ox+x,oy+y,shade?'#'+shade.toString(16).padStart(2,'0').repeat(3):'#00000000',Boolean(shade))
    }
  })
  const off=[0,0,0],on=[1,1,1]
  for(const sign of[-1,1]){
    const x=sign*(feet?1.9:5),bottom=feet?.2:10.3,width=feet?5:5.4,height=feet?7.4:8.6
    const limb=group(sign<0?(feet?'rightLeg':'rightArm'):(feet?'leftLeg':'leftArm'),root,[x,feet?12:22,0])
    for(let frame=0;frame<8;frame++){
      const active=group(`frame_${sign}_${frame}`,limb,[x,bottom,0])
      const scale={0:frame===0?on:off}
      if(frame>0)scale[frame/8]={pre:off,post:on}
      scale[(frame+1)/8]={pre:on,post:off}
      scale[1]=frame===0?{pre:off,post:on}:frame===7?{pre:on,post:off}:off
      m.tracks[active.name]={scale}
      for(const core of[false,true]){
        const channel=core?(mixed?null:1):(mixed&&sign>0?1:0)
        const node=channel===null?active:m.bone(`color_${channel}_${active.name}_${core?'core':'outer'}`,active.name,[x,bottom,0])
        const uv=core?[64+frame%4*16,64+Math.floor(frame/4)*16]:[frame%4*16,Math.floor(frame/4)*24+(mixed&&sign>0?48:0)]
        const shape=core?[16,16]:[16,24]
        for(let side=0;side<4;side++)node.cubes.push({name:`${core?'core':'sprite'}_${sign}_${frame}_${side}`,origin:[x-width/2,bottom,core?-2.45:-2.55],size:[width,height,0],pivot:[x,bottom,0],rotation:[0,side*90,0],uv:{north:{uv,uv_size:shape}}})
      }
    }
  }
  return k.finish()
}
