export function paintedTail(k,index){
  const{m,root,group,cycle,paintings}=k,cat=index===2,fox=index===1,kitsune=index===6
  m.allowOutline=false;m.channels=[{label:'Fur',default:kitsune?'#e7e1dc':fox?'#d18b50':cat?'#b28b6b':'#a48b6a'},{label:'Tail tip',default:kitsune?'#bb6872':'#eae2d2'}]
  paintings.push(put=>{
    for(let y=0;y<64;y++)for(let x=0;x<32;x++){
      const q=y/63,center=cat?15.5+Math.sin(q*Math.PI*1.6)*7:15.5+Math.sin(q*Math.PI)*3
      const width=cat?2.3:Math.pow(Math.sin(Math.PI*q),.5)*(kitsune?11:fox?10.3:10)
      const strand=cat?0:((x*3+y*7)%11<4?1:0),distance=Math.abs(x-center)
      if(q<.02||distance>width-strand)continue
      const shade=Math.round(Math.max(65,Math.min(255,244-distance/(width||1)*77-y*.34+Math.sin((x+y*.6)*.8)*7)))
      put(x,64+y,'#'+shade.toString(16).padStart(2,'0').repeat(3))
    }
  })
  const count=kitsune?5:1,h=kitsune?20:fox?17:cat?12:12,w=kitsune?7:fox?6:cat?3.5:4.7
  for(let n=0;n<count;n++){
    const tail=group('tail_'+n,root,[0,12,4.2],[kitsune?-24:fox?-30:-135,0,kitsune?(n-2)*24:cat?-15:0])
    for(let row=0;row<2;row++){
      const node=m.bone('color_'+(row===0?1:0)+'_tail_'+n+'_'+row,tail.name,[0,12,4.2])
      const uv=[0,64+row*32],size=[32,32]
      node.cubes.push({name:'fur_panel_'+n+'_'+row,origin:[-w/2,12+(1-row)*h/2,4.2],size:[w,h/2,.12],uv:{north:{uv,uv_size:size},south:{uv:[32,64+row*32],uv_size:[-32,32]}}})
    }
    cycle(tail,'rotation',t=>[1.2*Math.sin((t-n*.1)*Math.PI*2),3.5*Math.sin((t-n*.1)*Math.PI*2),0])
  }
  return k.finish()
}
