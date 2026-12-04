import {Euler,Matrix4,Quaternion,Vector3} from 'three'

const radians=degrees=>degrees.map(value=>value*Math.PI/180)

function floorOf(parts){
  const transforms=new Map();let floor=-Infinity
  for(const part of parts){
    const matrix=new Matrix4().compose(new Vector3(...part.offset),new Quaternion().setFromEuler(new Euler(...(part.rotation??[0,0,0]),'ZYX')),new Vector3(1,1,1))
    if(part.parent)matrix.premultiply(transforms.get(part.parent))
    transforms.set(part.name,matrix)
    for(const cube of part.cubes)for(const x of[0,1])for(const y of[0,1])for(const z of[0,1]){
      const point=new Vector3(...[x,y,z].map((n,i)=>cube.origin[i]+n*cube.size[i]+(n?1:-1)*(cube.inflate??0))).applyMatrix4(matrix)
      floor=Math.max(floor,point.y)
    }
  }
  return floor
}

function separateEars(source,indices){
  const head=source.parts.find(part=>part.name==='head'),ears=[]
  for(const index of indices){
    const cube=structuredClone(head.cubes[index]),offset=cube.origin.map((n,i)=>n+cube.size[i]*(i===1?1:.5))
    cube.origin=cube.origin.map((n,i)=>n-offset[i])
    ears.push({name:offset[0]<0?'right_ear':'left_ear',parent:'head',offset,cubes:[cube]})
  }
  head.cubes=head.cubes.filter((cube,index)=>!indices.includes(index))
  source.parts.splice(source.parts.indexOf(head)+1,0,...ears)
}

export function seatedNativePet(original,id){
  const source=structuredClone(original)
  const pose=(name,offset,rotation=[0,0,0],parent)=>{
    const part=source.parts.find(part=>part.name===name)
    if(!part)throw new Error('Missing seated pet part: '+name)
    part.offset=offset;part.rotation=radians(rotation)
    if(parent===null)delete part.parent
    else if(parent!==undefined)part.parent=parent
    return part
  }
  if(id==='original_baby_chicken'){
    pose('body',[0,22.05,-1.25])
    for(const side of['left','right']){
      const leg=pose(side+'_leg',[side==='left'?1:-1,24,-.75])
      const[shin,toe]=leg.cubes,[u,v]=shin.uv
      Object.assign(shin,{origin:[-.5,0,-.5],size:[1,0,1.3],uvFaces:{up:{uv:[u,v],uv_size:[1,2]}}})
      Object.assign(toe,{origin:[-.5,0,-1.5],size:[1,0,1],uvFaces:{up:{uv:[toe.uv[0]+1,toe.uv[1]],uv_size:[1,1]}}})
    }
    pose('right_wing',[2,-.25,1.25],[0,0,0],'body');pose('left_wing',[-2,-.25,1.25],[0,0,0],'body')
  }else if(id==='original_cat'){
    pose('body',[0,20.5,.5],[-70,0,0]);pose('head',[0,18.3,-1.5])
    for(const[side,sign]of[['right',-1],['left',1]]){
      pose(side+'_front_leg',[sign,22.5,-.6])
      pose(side+'_hind_leg',[sign*1.2,23.5,1.8],[-90,0,0])
    }
    pose('tail1',[0,24.4,2.4],[90,-12,0]);separateEars(source,[1,2])
  }else if(id==='original_baby_fox'){
    pose('body',[0,20.5,.5],[-55,0,0]);pose('head',[0,17.8,0])
    for(const[side,sign]of[['right',-1],['left',1]]){
      pose(side+'_front_leg',[sign*1.5,22.1,-1])
      pose(side+'_hind_leg',[sign*1.5,23.1,1],[-90,0,0])
    }
    pose('tail',[0,22.58,2.3],[0,70,0],null);separateEars(source,[2,3])
  }else if(id==='original_baby_wolf'){
    pose('body',[0,20.1,.8],[-60,0,0]);pose('head',[0,17.4,-1.8])
    for(const[side,sign]of[['right',-1],['left',1]]){
      pose(side+'_front_leg',[sign*1.6,21.6,-1])
      pose(side+'_hind_leg',[sign*1.7,23.6,1.3],[-90,0,0])
    }
    pose('tail',[0,23.6,2.4],[0,55,0]);pose('tail_r1',[0,0,0],[-90,0,0])
  }else return source
  source.standingY=floorOf(source.parts)
  return source
}
