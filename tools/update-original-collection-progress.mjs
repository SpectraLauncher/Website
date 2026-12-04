import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {collection,originalId} from './lib/original-collection.mjs'

if(!process.argv[2])throw new Error('Pass the downloaded reference-manifest.json path')
const reference=JSON.parse(await readFile(process.argv[2],'utf8'))
const manifest=JSON.parse(await readFile('creator-examples/blockbench/manifest.json','utf8')),models=[]
for(const[group,titles]of Object.entries(collection))for(const title of titles){
  const id=originalId(title),entry=reference.cosmetics.find(item=>item.requested===title),model=manifest.models.find(item=>item.id===id)
  if(!entry||!model)throw new Error('Missing reference or source model for '+title)
  const files=entry.files.map(file=>file.path.replaceAll('\\','/'))
  const path=files.find(path=>path==='geometry.steve.json')??files.find(path=>path.endsWith('/geometry.steve.json'))??files.find(path=>path==='geometry.alex.json')
  let solids=0,planes=0
  if(path){const file=JSON.parse(await readFile(resolve(entry.folder,path),'utf8'));for(const bone of file['minecraft:geometry']?.[0]?.bones??[])for(const cube of bone.cubes??[]){if(cube.size.every(n=>n>0))solids++;else if(cube.size.filter(n=>n>0).length===2)planes++}}
  const dimension=solids?'3d':planes?'2d':title==='Headless'?'visibility':'emitter'
  models.push({id,title:model.title,group,referenceId:entry.id,referenceGeometry:dimension,referenceSolids:solids,referencePlanes:planes,status:model.draft?'rejected-draft':'rebuilt',...(model.id==='original_mech_wings'?{styles:['3d','2d']}: {})})
}
const progress={total:models.length,rebuilt:models.filter(item=>item.status==='rebuilt').length,remaining:models.filter(item=>item.status!=='rebuilt').length,models}
await writeFile('creator-examples/original-collection-progress.json',JSON.stringify(progress,null,2)+'\n')
console.log(JSON.stringify({total:progress.total,rebuilt:progress.rebuilt,remaining:progress.remaining}))
