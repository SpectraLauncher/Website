import { mkdir, readFile, writeFile, unlink, rmdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { originalApi, originalModels, originalParticles, particlePng, collection } from './lib/original-collection.mjs'
import { projectFromExport } from './lib/blockbench-project.mjs'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
export async function generateOriginalCollection(ids=[]) {
  const output=resolve(root,'creator-examples/blockbench'),entries=[]
  const skin=await sharp(resolve(root,'public/skins/makotopd-c99628852983.png')).ensureAlpha().raw().toBuffer()
  const previous=JSON.parse(await readFile(resolve(output,'candle_aura/candle_aura.bbmodel'),'utf8'))
  const api=originalApi(skin),models=[...originalModels(api,ids),...originalParticles(api,ids)]
  if(ids.some(id=>!models.some(model=>model.id===id)))throw new Error('Unknown original model ID')
  const json=(path,value)=>writeFile(path,JSON.stringify(value,null,2)+'\n')
  for(const m of models){
    if(ids.length&&!ids.includes(m.id))continue
    const folder=resolve(output,m.id),exported=resolve(folder,'export');await mkdir(exported,{recursive:true})
    const texture=await m.texture,geometry=m.geometry(),animations=m.animation()
    const files={'geometry.json':geometry,'animations.json':animations,'texture.png':texture.png.toString('base64'),'emissive.png':texture.emissive.toString('base64')}
    if(m.channels?.length)files['channels.json']=m.channels
    else await unlink(resolve(exported,'channels.json')).catch(error=>{if(error.code!=='ENOENT')throw error})
    if(m.styles)files['variants.json']=m.styles
    for(const [name,value] of Object.entries(files))if(name.endsWith('.json'))await json(resolve(exported,name),value);else await writeFile(resolve(exported,name),Buffer.from(value,'base64'))
    const project=projectFromExport(m.title,geometry,animations,texture.png,previous)
    Object.assign(project,{name:m.title,model_identifier:'spectra.'+m.id,visible_box:[6,5,1]})
    for (const cube of project.elements) if (cube.export === false && m.hiddenParts?.includes(cube.name.replace('ref_', ''))) cube.visibility = false
    const hideInEditor=nodes=>{for(const node of nodes)if(typeof node==='object'){if(m.styles?.[0]?.hide?.includes(node.name))node.visibility=false;hideInEditor(node.children??[])}}
    hideInEditor(project.outliner)
    await json(resolve(folder,m.id+'.bbmodel'),project)
    const variants=[]
    if(m.category==='arms'){
      const classic=structuredClone(geometry)
      for(const b of classic['minecraft:geometry'][0].bones)for(const cube of b.cubes??[])if(cube.name.startsWith('cuff_')||cube.name.startsWith('sprite_')||cube.name.startsWith('core_')){cube.origin[0]-=.2;cube.size[0]+=.4}
      await mkdir(resolve(folder,'classic'),{recursive:true});await json(resolve(folder,'classic/geometry.json'),classic)
      await json(resolve(folder,'classic',m.id+'-classic.bbmodel'),projectFromExport(m.title+' Classic',classic,animations,texture.png,project));variants.push('classic')
    }
    let upload=files
    if(m.particle){
      const native=resolve(folder,'particle');await mkdir(native,{recursive:true});const image=await particlePng(m.particle)
      await json(resolve(native,'particle.json'),m.particle.definition);await writeFile(resolve(native,'particle.png'),image)
      upload={'particle.json':m.particle.definition,'particle.png':image.toString('base64')}
    }else{
      for(const name of['particle.json','particle.png'])await unlink(resolve(folder,'particle',name)).catch(error=>{if(error.code!=='ENOENT')throw error})
      await rmdir(resolve(folder,'particle')).catch(error=>{if(error.code!=='ENOENT')throw error})
    }
    await json(resolve(folder,m.id+'.spectra-cosmetic'),{format:1,slot:m.slot,allowOutline:m.allowOutline??!m.particle,files:upload})
    entries.push({id:m.id,title:m.title,summary:m.summary,category:m.category,websiteSlot:m.slot,attachment:m.attachment,cubes:m.bones.reduce((n,b)=>n+b.cubes.length,0),bones:m.bones.length,animationLength:m.length,variants,channels:m.channels,allowOutline:m.allowOutline??!m.particle,tags:['new'],original:true,draft:m.draft??true,...(m.fixedTexture?{fixedTexture:true}: {})})
  }
  return entries
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const path=resolve(root,'creator-examples/blockbench/manifest.json'),manifest=JSON.parse(await readFile(path,'utf8'))
  const entries=await generateOriginalCollection(process.argv.slice(2)),replacements=new Map(entries.map(item=>[item.id,item]))
  manifest.models=manifest.models.map(item=>replacements.get(item.id)??item)
  manifest.models.push(...entries.filter(item=>!manifest.models.some(previous=>previous.id===item.id)))
  await writeFile(path,JSON.stringify(manifest,null,2)+'\n')
  await writeFile(resolve(root,'creator-examples/original-collection.json'),JSON.stringify({authorship:'Spectra designs and documented vanilla Minecraft adaptations; no Essential asset data redistributed.',requested:collection,models:manifest.models.filter(item=>item.original)},null,2)+'\n')
  console.log(`Created ${entries.length} original cosmetics (${entries.filter(item=>item.category==='particles').length} native particle effects)`)
}
