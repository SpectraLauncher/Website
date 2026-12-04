const gray=value=>'#'+Math.round(Math.max(0,Math.min(255,value))).toString(16).padStart(2,'0').repeat(3)

function paintedStroke(width,height,paths,kind){
  const segments=[]
  for(const points of paths){
    const lengths=points.slice(1).map((point,i)=>Math.hypot(point[0]-points[i][0],point[1]-points[i][1])),total=lengths.reduce((sum,n)=>sum+n,0)
    let along=0
    for(let i=0;i<lengths.length;i++){
      segments.push({a:points[i],b:points[i+1],length:lengths[i],along,total})
      along+=lengths[i]
    }
  }
  return Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>{
    let best=null
    for(const segment of segments){
      const{a,b,length,along,total}=segment,dx=b[0]-a[0],dy=b[1]-a[1]
      const t=Math.max(0,Math.min(1,((x+.5-a[0])*dx+(y+.5-a[1])*dy)/(length*length)))
      const px=x+.5-a[0]-dx*t,py=y+.5-a[1]-dy*t,radius=Math.max(.55,a[2]+(b[2]-a[2])*t),ratio=Math.hypot(px,py)/radius
      if(ratio>1||best&&ratio>=best.ratio)continue
      best={ratio,side:(-dy*px+dx*py)/length/radius,along:along+t*length,t:(along+t*length)/total}
    }
    if(!best)return null
    let shade=236-75*best.ratio-27*best.side
    if(kind==='antler')shade-=(x+y*2)%7===0?19:0
    else if(Math.floor(best.along)%4===0)shade-=kind==='gothic'?45:23
    if(best.side<-.25&&best.side>-.6)shade+=17
    shade=[128,168,208,248].reduce((nearest,value)=>Math.abs(value-shade)<Math.abs(nearest-shade)?value:nearest)
    return{shade,channel:best.t>.82?1:0}
  }))
}

export function hornAntlerArt(k,index){
  const{m,root,group,box}=k,kind={1:'demon',3:'gothic',5:'antler'}[index]
  if(!kind)throw new Error('Unsupported horn profile: '+index)
  m.channels=kind==='antler'?[{label:'Antler',default:'#a77e59'},{label:'Tips',default:'#d9c09a'}]:kind==='demon'?[{label:'Horn',default:'#ab444f'},{label:'Tips',default:'#e78874'}]:[{label:'Horn',default:'#4e3b65'},{label:'Tips',default:'#b18acd'}]
  m.allowOutline=false;m.draft=false;m.length=4
  m.summary={demon:'Curved demon horns drawn on angled cutout planes, with shaded ridges and independently colored tips.',gothic:'Curled ram horns and two forward spikes, combining simple solid bases with painted cutout profiles.',antler:'Branching deer antlers made from intersecting painted planes, with warm grain and pale tips.'}[kind]
  const ornament=group(kind==='antler'?'antlers':'horns',root,[0,32,0])
  m.animate(ornament,'rotation',[[0,[0,0,0]],[4,[0,0,0]]])
  const sprites=[]
  const sprite=(name,width,height,paths)=>{
    const textureWidth=width/2,textureHeight=height/2
    const value={name,width,height,textureWidth,textureHeight,top:32+sprites.length*32,pixels:paintedStroke(textureWidth,textureHeight,paths.map(points=>points.map(point=>point.map(n=>n/2))),kind)}
    sprites.push(value);return value
  }
  const main=kind==='demon'?sprite('sickle',18,28,[[[4,27,3],[3.5,21,3.1],[5,15,2.7],[8.5,10,2.2],[10,6,1.6],[8.5,3,1],[7,1,.15]]]):kind==='gothic'?sprite('ram_curl',24,28,[[[4,25,3.1],[3,18,3],[4,11,2.7],[8,5,2.5],[13,5,2.2],[18,9,1.9],[20,15,1.6],[17,20,1.3],[13,20,1],[12,17,.2]]]):sprite('stem',16,30,[
    [[2,29,2.2],[3,24,2],[7,19,1.7],[11,13,1.35],[11,7,1],[9,3,.6],[10,1,.15]],
    [[4,23,1.3],[2,18,.9],[2,13,.15]],
    [[8,17,1.05],[7,12,.7],[8,8,.15]],
  ])
  const extra=kind==='gothic'?sprite('forward_spike',12,26,[[[3,25,3.2],[4,18,2.8],[5,11,2.1],[8,6,1.25],[7,2,.15]]]):kind==='antler'?sprite('crown',24,24,[
    [[1,23,1.7],[6,20,1.6],[11,16,1.4],[16,13,1.2],[21,10,.85],[22,4,.15]],
    [[11,16,1.05],[11,9,.7],[9,5,.15]],
    [[16,13,.9],[17,6,.6],[15,2,.15]],
  ]):null
  k.paintings.push(put=>{
    for(let y=0;y<4;y++)for(let x=0;x<4;x++)put(x,96+y,gray(y===3?128:x===0?168:x===3?208:248))
    for(const image of sprites)for(let y=0;y<image.textureHeight;y++)for(let x=0;x<image.textureWidth;x++){
      const pixel=image.pixels[y][x]
      for(const channel of[0,1])put(channel*32+x,image.top+y,pixel?.channel===channel?gray(pixel.shade):'#00000000')
    }
  })
  const place=(parent,label,image,anchor,pin,pixel,sign)=>{
    const origin=[anchor[0]-(sign<0?image.width-pin[0]:pin[0])*pixel,anchor[1]-(image.height-pin[1])*pixel,anchor[2]]
    for(const channel of[0,1]){
      const layer=group('color_'+channel+'_'+label,parent,anchor)
      layer.cubes.push({name:label+'_'+channel,origin:[...origin],size:[image.width*pixel,image.height*pixel,0],uv:{north:{uv:[channel*32+(sign<0?image.textureWidth:0),image.top],uv_size:[sign*image.textureWidth,image.textureHeight]}}})
    }
  }
  const backing=(parent,name,origin,size)=>{
    box(parent,name,origin,size,'main')
    const cube=m.bones.flatMap(bone=>bone.cubes).find(cube=>cube.name===name)
    for(const face of Object.keys(cube.uv))cube.uv[face]={uv:[0,96],uv_size:[4,4]}
  }
  for(const sign of[-1,1]){
    const side=sign<0?'right':'left'
    if(kind==='demon'){
      const anchor=[sign*3.1,31.65,-.45],horn=group('horn_'+side,ornament,anchor,[0,sign*32,0])
      place(horn,side+'_sickle',main,anchor,[4,27],.27,sign)
    }else if(kind==='antler'){
      const anchor=[sign*2.35,31.65,.3],stem=group('antler_'+side,ornament,anchor,[0,sign*16,0]),pixel=.27
      place(stem,side+'_stem',main,anchor,[2,29],pixel,sign)
      const joint=[anchor[0]+sign*5*pixel,anchor[1]+10*pixel,anchor[2]],branch=group('antler_'+side+'_branch',stem,joint,[0,-sign*52,0])
      place(branch,side+'_crown',extra,joint,[1,23],pixel,sign)
    }else{
      const anchor=[sign*3.2,31.55,1.2],curl=group('horn_'+side+'_curl',ornament,anchor,[-20,-sign*55,sign*10])
      place(curl,side+'_curl',main,anchor,[4,25],.28,sign)
      for(const[n,[dy,width,height]]of[[0,1.25,2.1],[2,1.2,1.7]].entries())backing(curl,side+'_curl_base_'+n,[anchor[0]-width/2,anchor[1]+dy-.2,anchor[2]+.025],[width,height,.7-n*.15])
      const front=[sign*2.6,31.65,-2.3],spike=group('horn_'+side+'_spike',ornament,front,[7,sign*8,-sign*14])
      place(spike,side+'_spike',extra,front,[3,25],.24,sign)
      backing(spike,side+'_spike_base',[front[0]-.55,front[1]-.2,front[2]+.025],[1.1,1.7,.7])
    }
  }
  return k.finish()
}
