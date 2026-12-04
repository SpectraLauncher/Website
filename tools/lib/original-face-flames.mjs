export function faceFlames(k){
  const{m,root,group,paintings}=k
  m.channels=[{label:'Flames',default:'#f1a063'},{label:'Core',default:'#fff0c1'}];m.allowOutline=false;m.length=1
  paintings.push(put=>{
    for(let frame=0;frame<8;frame++)for(let y=0;y<16;y++)for(let x=0;x<32;x++){
      const cx=x<16?7.5:23.5,dx=x-cx,phase=frame/8*Math.PI*2,width=(y+1)*.27,center=Math.sin(y*.6+phase)*1.1
      const outer=y>3&&y<15&&Math.abs(dx-center)<width||y>6&&y<14&&Math.abs(dx-4-Math.sin(phase+y))<1
      const core=y>10&&y<15&&Math.abs(dx)<(y-9)*.39
      const ox=frame%4*32,oy=64+Math.floor(frame/4)*16,shade=Math.min(255,153+y*6)
      put(ox+x,oy+y,outer?'#'+shade.toString(16).repeat(3):'#00000000',outer)
      put(ox+x,oy+32+y,core?'#ffffff':'#00000000',core)
    }
  })
  for(let frame=0;frame<8;frame++){
    const active=group('flame_frame_'+frame,root,[0,28,-4.95]),on=[1,1,1],off=[0,0,0],scale={0:frame===0?on:off}
    if(frame>0)scale[frame/8]={pre:off,post:on}
    scale[(frame+1)/8]={pre:on,post:off};scale[1]=frame===0?{pre:off,post:on}:frame===7?{pre:on,post:off}:off
    m.tracks[active.name]={scale}
    for(let channel=0;channel<2;channel++){
      const node=m.bone('color_'+channel+'_flame_'+frame,active.name,[0,28,-4.95])
      node.cubes.push({name:'flame_plane_'+frame+'_'+channel,origin:[-4.1,27.5,-4.95-channel*.03],size:[8.2,4.6,0],uv:{north:{uv:[frame%4*32,64+Math.floor(frame/4)*16+channel*32],uv_size:[32,16]}}})
    }
  }
  return k.finish()
}
