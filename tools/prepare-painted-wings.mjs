import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import sharp from 'sharp'
import {paintedWingConfig} from './lib/painted-wing-config.mjs'

const ids=process.argv.slice(2)
for(const[id,config]of Object.entries(paintedWingConfig)){
  if(ids.length&&!ids.includes(id))continue
  const dir=resolve('creator-examples/source-overrides',id)
  const source=await readFile(resolve(dir,'wing-source.png'))
  const{data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  let left=info.width,top=info.height,right=0,bottom=0
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(data[(y*info.width+x)*4+3]>=250){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)}
  if(right<=left||bottom<=top)throw new Error('No opaque sprite in '+id)
  const tile=await sharp(source).extract({left,top,width:right-left+1,height:bottom-top+1}).resize(64,128,{fit:'fill',kernel:'nearest'}).toColourspace('srgb').ensureAlpha().raw().toBuffer()
  const atlas=Buffer.alloc(128*128*4),glow=Buffer.alloc(atlas.length),counts=[0,0]
  for(let y=0;y<128;y++)for(let x=0;x<64;x++){
    const at=(y*64+x)*4
    if(tile[at+3]<250)continue
    const gray=Math.round(tile[at]*.2126+tile[at+1]*.7152+tile[at+2]*.0722)
    const channel=gray>=config.threshold?1:0,dest=(y*128+channel*64+x)*4,rgba=[gray,gray,gray,255]
    atlas.set(rgba,dest);counts[channel]++
    if(config.emissive&&channel===1)glow.set(rgba,dest)
  }
  if(counts.some(n=>n<8))throw new Error('Missing material region in '+id)
  await mkdir(dir,{recursive:true})
  const png=bytes=>sharp(bytes,{raw:{width:128,height:128,channels:4}}).png().toBuffer()
  await writeFile(resolve(dir,'wing-materials.png'),await png(atlas))
  await writeFile(resolve(dir,'wing-emissive.png'),await png(glow))
  console.log(id,counts.join('/'))
}
