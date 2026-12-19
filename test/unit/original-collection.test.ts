import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { Euler, Group, Matrix4, Mesh, Quaternion, Vector3 } from 'three'
import { collection, originalId } from '../../tools/lib/original-collection.mjs'
import { seatedNativePet } from '../../tools/lib/head-pet-poses.mjs'
import { DECORATION_SLOTS, wearableIds } from '../../shared/utils/decorations'
import { decorationHiddenParts } from '../../shared/utils/decoration-visibility'
import { holdPlayerVisibility } from '../../app/lib/decorations/playerVisibility'
import { validateDecorationBundle } from '../../server/utils/decoration-bundle'
import { parseAnimation, parseGeometry, poseBone } from '../../app/lib/decorations/bedrock'
import { catalogPose, decorationRenderFaces, renderCatalogDecoration } from '../../app/lib/decorations/catalogRender'

const root = 'creator-examples/blockbench'
const manifest = JSON.parse(readFileSync(root + '/manifest.json', 'utf8'))
const json = (id: string, file: string) => JSON.parse(readFileSync(`${root}/${id}/${file}`, 'utf8'))
const geometry = (title: string) => json(originalId(title), 'export/geometry.json')

describe('original Spectra collection', () => {
  it('covers all 97 requested motifs with distinct identities and model data', () => {
    const titles = Object.values(collection).flat() as string[]
    expect(titles).toHaveLength(97)
    const original = manifest.models.filter((item: any) => item.original)
    expect(original).toHaveLength(97)
    expect(new Set(original.map((item: any) => item.id)).size).toBe(97)
    const rebuilt=[...collection.wings,...collection.head_pet,...collection.ears,...collection.face,...collection.head]
    for (const title of titles) expect(original.find((item: any) => item.id === originalId(title))).toMatchObject({ title: title === 'Jasper hat' ? 'Jester hat' : title, original: true, draft: !rebuilt.includes(title) })
    const hashes = titles.map(title => { const id = originalId(title); return createHash('sha256').update(JSON.stringify([geometry(title)['minecraft:geometry'][0].bones, existsSync(`${root}/${id}/export/channels.json`) ? json(id, 'export/channels.json') : []])).digest('hex') })
    expect(new Set(hashes).size).toBe(97)
  })
  it('has independent slots for accessories that can be worn together', () => {
    for (const slot of ['hat', 'face', 'ears', 'headpet', 'shoes']) expect(DECORATION_SLOTS).toContain(slot)
    const ids = ['Crown', 'Gas mask', 'Fox ears', 'Baby chicken', 'Fire feet'].map(originalId)
    const items = ids.map(id => { const m = manifest.models.find((m: any) => m.id === id); return { id, slot: m.websiteSlot, priceMinor: 0 } })
    expect(wearableIds(ids, items as any, [])).toHaveLength(5)
  })
  it('keeps the vanilla chick at eight elements and preserves every source texture pixel', async () => {
    const id=originalId('Baby chicken'),model=geometry('Baby chicken')['minecraft:geometry'][0]
    const bones=model.bones,cubes=bones.flatMap((bone:any)=>bone.cubes)
    expect(bones.map((bone:any)=>bone.name)).toEqual(['head','chick_body','chick_left_leg','chick_right_leg','chick_right_wing','chick_left_wing'])
    expect(cubes).toHaveLength(8)
    expect(cubes.filter((cube:any)=>cube.size.every((n:number)=>n>0)).map((cube:any)=>cube.size)).toEqual([[4,4,4],[2,1,1]])
    expect(Math.min(...cubes.map((cube:any)=>cube.origin[1]))).toBeCloseTo(32.2)
    expect(Math.max(...cubes.map((cube:any)=>cube.origin[1]+cube.size[1]))).toBeCloseTo(36.4)
    for(const cube of cubes.filter((cube:any)=>cube.size.includes(0)))expect(Object.keys(cube.uv)).toHaveLength(1)
    const source=readFileSync('creator-examples/source-overrides/original_baby_chicken/minecraft-26.2.png')
    expect(createHash('sha256').update(source).digest('hex')).toBe('2f894da0b092763cc80327dc1c437c304de183a537fbed14f3f3710af7382bf9')
    const pixels=await sharp(source).ensureAlpha().raw().toBuffer()
    const exported=await sharp(`${root}/${id}/export/texture.png`).extract({left:0,top:64,width:16,height:16}).ensureAlpha().raw().toBuffer()
    expect(exported).toEqual(pixels)
    expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({fixedTexture:true,channels:[],allowOutline:false})
    expect(existsSync(`${root}/${id}/export/channels.json`)).toBe(false)
  })
  it('keeps vanilla baby pets compact and preserves their UV pixels and nested rest poses', async () => {
    for(const[title,count]of[['Axolotl',11],['Cat',10],['Baby fox',10],['Baby wolf',10]] as const){
      const id=originalId(title),directory=`creator-examples/source-overrides/${id}`
      const fixture=seatedNativePet(JSON.parse(readFileSync(`${directory}/vanilla-model.json`,'utf8')),id)
      const provenance=JSON.parse(readFileSync(`${directory}/provenance.json`,'utf8'))
      const source=readFileSync(`${directory}/minecraft-26.2.png`)
      expect(createHash('sha256').update(source).digest('hex')).toBe(provenance.textureSha256)
      const pixels=await sharp(source).ensureAlpha().raw().toBuffer(),[width,height]=fixture.textureSize
      const exported=await sharp(`${root}/${id}/export/texture.png`).extract({left:0,top:64,width,height}).ensureAlpha().raw().toBuffer()
      expect(exported,title).toEqual(pixels)
      const file=geometry(title),bones=file['minecraft:geometry'][0].bones
      expect(bones.flatMap((bone:any)=>bone.cubes)).toHaveLength(count)
      expect(bones[0].name).toBe('head')
      expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({fixedTexture:true,channels:[],draft:false})
      const transforms=new Map<string,Matrix4>(),expected:Vector3[]=[]
      for(const part of fixture.parts){
        const rotation=part.rotation??[0,0,0]
        const matrix=new Matrix4().compose(new Vector3(...part.offset),new Quaternion().setFromEuler(new Euler(...rotation as [number,number,number],'ZYX')),new Vector3(1,1,1))
        if(part.parent)matrix.premultiply(transforms.get(part.parent)!)
        transforms.set(part.name,matrix)
        for(const cube of part.cubes)for(const x of[0,1])for(const y of[0,1])for(const z of[0,1]){
          const expand=cube.inflate??0
          const v=new Vector3(...[x,y,z].map((n,i)=>cube.origin[i]+n*cube.size[i]+(n?expand:-expand)) as [number,number,number]).applyMatrix4(matrix)
          expected.push(new Vector3(v.x*fixture.scale,32.2+(fixture.standingY-v.y)*fixture.scale,-v.z*fixture.scale))
        }
      }
      const actual=decorationRenderFaces({slot:'headpet',time:0,files:{'geometry.json':file,'animations.json':json(id,'export/animations.json')},textures:{'texture.png':{width:128,height:128,data:new Uint8ClampedArray(128*128*4)}}},catalogPose('headpet')).flatMap(face=>face.corners.map(point=>new Vector3(...point)))
      for(const point of actual)expect(Math.min(...expected.map(other=>other.distanceTo(point))),title).toBeLessThan(.00002)
      for(const point of expected)expect(Math.min(...actual.map(other=>other.distanceTo(point))),title).toBeLessThan(.00002)
    }
  })
  it('uses the painted compact angel-wing silhouette on flat articulated panels without overlapping faces', () => {
    const bones = geometry('Mixed angel wings')['minecraft:geometry'][0].bones
    expect(bones[0].name).toBe('body')
    const cubes = bones.flatMap((bone: any) => bone.cubes)
    expect(cubes.length).toBe(8)
    for (const cube of cubes) {
      expect(cube.size[2]).toBe(0)
      expect(Object.keys(cube.uv)).toEqual(['south'])
      expect(cube.origin[1]).toBeGreaterThanOrEqual(1)
      expect(cube.origin[1] + cube.size[1]).toBeLessThanOrEqual(32)
    }
    const item = manifest.models.find((item: any) => item.id === originalId('Mixed angel wings'))
    expect(item.allowOutline).toBe(false)
  })
  it('keeps the cube pets low-poly with lossless translucent atlases and a fixed foot plane', async () => {
    for(const[title,count]of[['Baby slime',5],['Baby sulfur cube',2]] as const){
      const id=originalId(title),directory=`creator-examples/source-overrides/${id}`
      const fixture=JSON.parse(readFileSync(`${directory}/vanilla-model.json`,'utf8'))
      const provenance=JSON.parse(readFileSync(`${directory}/provenance.json`,'utf8'))
      const file=geometry(title)
      expect(file['minecraft:geometry'][0].description.spectra_translucent).toBe(true)
      expect(file['minecraft:geometry'][0].bones.flatMap((bone:any)=>bone.cubes)).toHaveLength(count)
      let partial=0
      for(const source of provenance.textures){
        const bytes=readFileSync(`${directory}/${source.file}`)
        expect(createHash('sha256').update(bytes).digest('hex')).toBe(source.sha256)
        const pixels=await sharp(bytes).ensureAlpha().raw().toBuffer(),[width,height]=fixture.textureSize,[left,top]=source.offset
        const atlas=await sharp(`${root}/${id}/export/texture.png`).extract({left,top,width,height}).ensureAlpha().raw().toBuffer()
        expect(atlas).toEqual(pixels)
        for(let i=3;i<atlas.length;i+=4)if(atlas[i]!>0&&atlas[i]!<255)partial++
      }
      expect(partial).toBeGreaterThan(300)
      for(const time of[0,1.25,2.5,3.75,5]){
        const faces=decorationRenderFaces({slot:'headpet',time,files:{'geometry.json':file,'animations.json':json(id,'export/animations.json')},textures:{'texture.png':{width:128,height:128,data:new Uint8ClampedArray(128*128*4)}}},catalogPose('headpet'))
        expect(Math.min(...faces.flatMap(face=>face.corners.map(point=>point[1])))).toBeCloseTo(32.2,4)
      }
    }
  })
  it('gives the chibi tarantula six bent legs, two palps and separate fur and eye tint regions', async () => {
    const id=originalId('Little spider'),file=geometry('Little spider'),bones=file['minecraft:geometry'][0].bones
    const cubes=bones.flatMap((bone:any)=>bone.cubes)
    expect(cubes).toHaveLength(23)
    expect(cubes.filter((cube:any)=>cube.size.every((n:number)=>n>0))).toHaveLength(16)
    expect(bones.filter((bone:any)=>/^pet_(left|right)_(front|middle|hind)_leg$/.test(bone.name))).toHaveLength(6)
    expect(bones.filter((bone:any)=>/^spider_(left|right)_(front|middle|hind)_knee$/.test(bone.name))).toHaveLength(6)
    expect(cubes.filter((cube:any)=>cube.name.startsWith('front_palp_'))).toHaveLength(2)
    expect(cubes.filter((cube:any)=>cube.name.includes('eye_'))).toHaveLength(4)
    expect(cubes.find((cube:any)=>cube.name==='abdomen').size).toEqual([4.6,3,3.8])
    expect(json(id,'export/channels.json').map((channel:any)=>channel.label)).toEqual(['Fur','Legs & palps','Eyes'])
    expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({allowOutline:false})
    const emissive=await sharp(`${root}/${id}/export/emissive.png`).ensureAlpha().raw().toBuffer()
    let glow=0
    for(let y=48;y<54;y++)for(let x=0;x<8;x++)if(emissive[(y*128+x)*4+3])glow++
    expect(glow).toBe(44)
    for(const cube of cubes.filter((cube:any)=>!cube.name.includes('eye_')))for(const face of Object.values(cube.uv) as any[]){
      const[x,y]=face.uv,[width,height]=face.uv_size
      for(let v=y;v<y+height;v++)for(let u=x;u<x+width;u++)expect(emissive[(v*128+u)*4+3],cube.name).toBe(0)
    }
  })
  it('keeps the original head pets within twelve elements and binds only the player head', () => {
    for(const title of['Little endy','Raven','Raccoon','Duck']){
      const file=geometry(title),bones=file['minecraft:geometry'][0].bones,cubes=bones.flatMap((bone:any)=>bone.cubes)
      expect(cubes.length,title).toBeLessThanOrEqual(12)
      expect(cubes.filter((cube:any)=>cube.size.every((n:number)=>n>0)).length,title).toBeGreaterThanOrEqual(title==='Little endy'?6:8)
      expect(parseGeometry(file).filter(bone=>bone.part).map(bone=>bone.name)).toEqual(['head'])
      expect(cubes.some((cube:any)=>/_center$|_edge$/.test(cube.name))).toBe(false)
    }
  })
  it('rests pets on the head with folded hind legs and tucked bird feet', () => {
    for(const title of['Cat','Baby fox','Baby wolf']){
      const bones=geometry(title)['minecraft:geometry'][0].bones
      expect(bones.find((bone:any)=>bone.name==='pet_body').rotation[0],title).toBeLessThan(-45)
      for(const side of['left','right'])expect(bones.find((bone:any)=>bone.name===`pet_${side}_hind_leg`).rotation[0],title).toBe(-90)
    }
    const endy=geometry('Little endy')['minecraft:geometry'][0].bones.flatMap((bone:any)=>bone.cubes)
    for(const cube of endy.filter((cube:any)=>cube.name.startsWith('leg_'))){expect(cube.size[2]).toBeGreaterThan(cube.size[1]*3);expect(cube.origin[1]).toBe(32.2)}
    for(const title of['Raven','Duck']){
      const cubes=geometry(title)['minecraft:geometry'][0].bones.flatMap((bone:any)=>bone.cubes)
      expect(cubes.find((cube:any)=>cube.name==='body').origin[1]).toBeLessThan(32.5)
      for(const cube of cubes.filter((cube:any)=>cube.name.startsWith('leg_')))expect(cube.size[1]).toBeLessThan(.6)
    }
  })
  it('loops authored idle gestures smoothly while the pets stay in contact with the head', () => {
    for(const title of collection.head_pet){
      const id=originalId(title),file=geometry(title),definition=json(id,'export/animations.json'),animation=parseAnimation(definition,'idle')!
      expect(animation.loop,title).toBe(true)
      expect(animation.length,title).toBe(16)
      const authored=Object.values(definition.animations)[0] as any
      let moving=false
      for(const name of animation.bones.keys()){
        const first=poseBone(animation,name,0)!,before=poseBone(animation,name,15.99)!,after=poseBone(animation,name,.01)!,later=poseBone(animation,name,3.8)!
        for(const channel of['position','rotation','scale'] as const){
          const frames=authored.bones[name][channel]
          if(frames)expect(frames['16'],`${title}/${name}/${channel} seam`).toEqual(frames['0'])
          for(let axis=0;axis<3;axis++)expect(Math.abs((first[channel][axis]!-before[channel][axis]!)-(after[channel][axis]!-first[channel][axis]!)),`${title}/${name}/${channel} velocity`).toBeLessThan(.0005)
          if(first[channel].some((n,i)=>Math.abs(n-later[channel][i]!)>.001))moving=true
        }
      }
      expect(moving,title).toBe(true)
      for(const time of[0,1.15,3.35,6.1,7.6,10.6,11.1,15.99]){
        const faces=decorationRenderFaces({slot:'headpet',time,files:{'geometry.json':file,'animations.json':definition},textures:{'texture.png':{width:128,height:128,data:new Uint8ClampedArray(128*128*4)}}},catalogPose('headpet'))
        const floor=Math.min(...faces.flatMap(face=>face.corners.filter(point=>Math.abs(point[0])<=4&&Math.abs(point[2])<=4).map(point=>point[1])))
        expect(floor,`${title}@${time}`).toBeGreaterThan(32.15)
        expect(floor,`${title}@${time}`).toBeLessThan(32.26)
      }
    }
    for(const title of['Little endy','Raven']){
      const clip=parseAnimation(json(originalId(title),'export/animations.json'),'idle')!
      const name=title==='Raven'?'raven_eyes':'color_1_eyes'
      expect(poseBone(clip,name,3.35)!.scale[1]).toBeLessThan(.1)
      expect(poseBone(clip,name,3.6)!.scale[1]).toBe(1)
    }
  })
  it('keeps Mech Wings volumetric by default and offers the painted sprite as an alternate style', () => {
    const id=originalId('Mech wings'),variants=json(id,'export/variants.json')
    expect(variants).toEqual([{id:'sculpted',label:'3D',hide:['mech_2d']},{id:'painted',label:'2D',hide:['mech_3d']}])
    const file=geometry('Mech wings'),bones=file['minecraft:geometry'][0].bones
    const branch=(name:string,root:string):boolean=>name===root||Boolean(bones.find((bone:any)=>bone.name===name)?.parent&&branch(bones.find((bone:any)=>bone.name===name).parent,root))
    const solid=bones.filter((bone:any)=>branch(bone.name,'mech_3d')).flatMap((bone:any)=>bone.cubes)
    const flat=bones.filter((bone:any)=>branch(bone.name,'mech_2d')).flatMap((bone:any)=>bone.cubes)
    expect(solid.length).toBeGreaterThan(70)
    expect(solid.every((cube:any)=>cube.size.every((n:number)=>n>0))).toBe(true)
    expect(flat).toHaveLength(8)
    expect(flat.every((cube:any)=>cube.size[2]===0)).toBe(true)
    const poses=json(id,'export/animations.json').animations
    const tracks=Object.values(poses)[0] as any
    expect(Object.keys(tracks.bones).filter(name=>/^mech_(left|right)_finger_\d$/.test(name))).toHaveLength(8)
  })
  it('uses a hybrid of thin profiles and simple backing volumes for the rebuilt animal ears', async () => {
    for(const title of['Kitsune ears','Fox ears','Cat ears']){
      const id=originalId(title),file=geometry(title),bones=file['minecraft:geometry'][0].bones,cubes=bones.flatMap((bone:any)=>bone.cubes)
      expect(cubes.filter((cube:any)=>cube.size.every((n:number)=>n>0)),title).toHaveLength(4)
      const planes=cubes.filter((cube:any)=>cube.size[2]===0)
      expect(planes,title).toHaveLength(4)
      for(const plane of planes)expect(Object.keys(plane.uv)).toEqual(['north'])
      expect(parseGeometry(file).filter(bone=>bone.part).map(bone=>bone.name)).toEqual(['head'])
      expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({draft:false,allowOutline:false,animationLength:16})
      const texture=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),front=planes.find((cube:any)=>cube.name==='left_fur_profile')
      const[width,height]=front.uv.north.uv_size,innerRows:number[]=[]
      let silhouette=0
      for(let y=0;y<height;y++){
        let inner=0
        for(let x=0;x<width;x++){
          const fur=texture[((32+y)*128+x)*4+3]!,accent=texture[((32+y)*128+20+x)*4+3]!
          expect(Boolean(fur&&accent),`${title} overlapping masks`).toBe(false)
          if(fur||accent)silhouette++
          if(accent)inner++
        }
        if(inner)innerRows.push(y)
      }
      expect(silhouette).toBeGreaterThan(width*height*.3)
      expect(silhouette).toBeLessThan(width*height*.8)
      expect(innerRows.length).toBeGreaterThan(5)
      expect(innerRows.at(-1)!-innerRows[0]!+1).toBe(innerRows.length)
      const clip=parseAnimation(json(id,'export/animations.json'),'idle')!
      for(const[side,time]of[['right',4.4],['left',10.1]] as const){
        const name='ear_'+side,first=poseBone(clip,name,0)!,end=poseBone(clip,name,16)!,peak=poseBone(clip,name,time)!
        expect(end).toEqual(first)
        expect(Math.abs(peak.rotation[2]!)).toBeGreaterThan(.07)
        expect(first.position).toEqual([0,0,0])
        const before=poseBone(clip,name,15.99)!,after=poseBone(clip,name,.01)!
        for(let axis=0;axis<3;axis++)expect(Math.abs(first.rotation[axis]!-before.rotation[axis]!-(after.rotation[axis]!-first.rotation[axis]!))).toBeLessThan(.0005)
      }
    }
  })
  it('keeps the original collection progress consistent with the ready manifest entries', () => {
    const progress=JSON.parse(readFileSync('creator-examples/original-collection-progress.json','utf8'))
    const ready=manifest.models.filter((item:any)=>item.original&&!item.draft)
    expect(progress.rebuilt).toBe(ready.length)
    expect(progress.remaining).toBe(97-ready.length)
    for(const item of progress.models)expect(item.status).toBe(ready.some((entry:any)=>entry.id===item.id)?'rebuilt':'rejected-draft')
  })
  it('uses pointed side volumes, hinged cutout folds and round cutout profiles for the final three ear pairs', async () => {
    for(const[title,solids,planes]of[['Elf ears',2,4],['Dog ears',0,8],['Panda ears',0,6]] as const){
      const id=originalId(title),file=geometry(title),bones=file['minecraft:geometry'][0].bones,cubes=bones.flatMap((bone:any)=>bone.cubes)
      expect(cubes.filter((cube:any)=>cube.size.every((n:number)=>n>0)),title).toHaveLength(solids)
      expect(cubes.filter((cube:any)=>cube.size.includes(0)),title).toHaveLength(planes)
      expect(parseGeometry(file).filter(bone=>bone.part).map(bone=>bone.name)).toEqual(['head'])
      expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({draft:false,allowOutline:false,animationLength:16})
      const pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),clip=parseAnimation(json(id,'export/animations.json'),'idle')!
      for(const cube of cubes)for(const face of Object.values(cube.uv) as any[]){
        const[x,y]=face.uv,[width,height]=face.uv_size
        for(let v=Math.min(y,y+height);v<Math.max(y,y+height);v++)for(let u=Math.min(x,x+width);u<Math.max(x,x+width);u++)if(pixels[(v*128+u)*4+3])expect([128,168,208,248],title).toContain(pixels[(v*128+u)*4])
      }
      for(const side of['left','right']){
        const name='ear_'+side,bone=bones.find((bone:any)=>bone.name===name),first=poseBone(clip,name,0)!,peak=poseBone(clip,name,side==='left'?10.1:4.4)!
        expect(bone.parent).toBe('head');expect(Math.abs(bone.pivot[0])).toBeLessThan(4);expect(bone.pivot[1]).toBeLessThan(32)
        expect(poseBone(clip,name,16)).toEqual(first)
        expect(Math.abs(peak.rotation[2]!)).toBeGreaterThan(.015)
        expect(peak.position).toEqual([0,0,0]);expect(peak.scale).toEqual([1,1,1])
        if(title==='Elf ears'){
          expect(bone.pivot[1]).toBeLessThan(29)
          const profile=cubes.find((cube:any)=>cube.name===side+'_outer_0')
          expect(profile.uv.north.uv_size.map(Math.abs)).toEqual([8,10])
          expect(profile.size[1]).toBeLessThan(5)
        }
        if(title==='Dog ears'){
          const hinge=bones.find((bone:any)=>bone.name===name+'_fold'),front=cubes.find((cube:any)=>cube.name===side+'_fur_profile'),fold=cubes.find((cube:any)=>cube.name===side+'_fold')
          expect(hinge.parent).toBe(name)
          expect(hinge.rotation[0]).toBeGreaterThan(90)
          expect(hinge.pivot[1]).toBeCloseTo(front.origin[1]+front.size[1],6)
          expect(fold.origin[1]).toBe(hinge.pivot[1]);expect(fold.origin[2]).toBe(front.origin[2])
          const justFold={...file,'minecraft:geometry':[{...file['minecraft:geometry'][0],bones:bones.map((bone:any)=>({...bone,cubes:bone.cubes.filter((cube:any)=>cube.name===side+'_fold')}))}]}
          const face=decorationRenderFaces({slot:'ears',time:0,files:{'geometry.json':justFold},textures:{'texture.png':{width:128,height:128,data:new Uint8ClampedArray(pixels)}}},catalogPose('ears'))[0]!
          const tipZ=(face.corners[0]![2]+face.corners[1]![2])/2,rootZ=(face.corners[2]![2]+face.corners[3]![2])/2
          expect(tipZ-rootZ).toBeGreaterThan(.9)
        }
      }
      if(title==='Dog ears'){expect(pixels[(32*128+3)*4+3]).toBe(255);expect(pixels[(66*128+3)*4+3]).toBe(255)}
      if(title==='Panda ears')expect(cubes.find((cube:any)=>cube.name==='left_fur_profile').uv.north.uv_size).toEqual([7,7])
    }
  })
  it('keeps the next animal ears coarse and nests their animated roots inside the head', async () => {
    for(const[title,solids,planes,grid]of[['Wolf ears',4,4,[7,10]],['Bunny ears',2,4,[5,16]],['Deer ears',0,6,[9,6]]] as const){
      const id=originalId(title),file=geometry(title),bones=file['minecraft:geometry'][0].bones,cubes=bones.flatMap((bone:any)=>bone.cubes)
      expect(cubes.filter((cube:any)=>cube.size.every((n:number)=>n>0)),title).toHaveLength(solids)
      expect(cubes.filter((cube:any)=>cube.size[2]===0),title).toHaveLength(planes)
      const front=cubes.find((cube:any)=>cube.name==='left_fur_profile')
      expect(front.uv.north.uv_size).toEqual(grid)
      expect(parseGeometry(file).filter(bone=>bone.part).map(bone=>bone.name)).toEqual(['head'])
      expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({draft:false,allowOutline:false,animationLength:16})
      const pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),clip=parseAnimation(json(id,'export/animations.json'),'idle')!
      for(const cube of cubes)for(const face of Object.values(cube.uv) as any[]){
        const[x,y]=face.uv,[width,height]=face.uv_size
        for(let v=Math.min(y,y+height);v<Math.max(y,y+height);v++)for(let u=Math.min(x,x+width);u<Math.max(x,x+width);u++){
          const at=(v*128+u)*4
          if(!pixels[at+3])continue
          expect([128,168,208,248],title).toContain(pixels[at])
        }
      }
      for(let y=0;y<grid[1];y++)for(let x=0;x<grid[0];x++)expect(Boolean(pixels[((32+y)*128+x)*4+3]&&pixels[((32+y)*128+20+x)*4+3]),title).toBe(false)
      const rootTexel=title==='Deer ears'?[0,3]:[Math.floor(grid[0]/2),grid[1]-1]
      expect(pixels[((32+rootTexel[1]!)*128+rootTexel[0]!)*4+3],title).toBe(255)
      for(const[side,time]of[['right',4.4],['left',10.1]] as const){
        const name='ear_'+side,bone=bones.find((bone:any)=>bone.name===name),first=poseBone(clip,name,0)!,peak=poseBone(clip,name,time)!
        expect(bone.parent).toBe('head')
        expect(Math.abs(bone.pivot[0]),title).toBeLessThanOrEqual(3.5)
        expect(bone.pivot[1],title).toBeLessThanOrEqual(31.6)
        if(title==='Bunny ears')expect(bone.pivot[1]).toBeCloseTo(30.55,6)
        expect(poseBone(clip,name,16)).toEqual(first)
        expect(Math.abs(peak.rotation[2]!)).toBeGreaterThan(.05)
        expect(peak.position).toEqual([0,0,0]);expect(peak.scale).toEqual([1,1,1])
      }
    }
  })
  it('keeps the horns and antlers coarse, with four grayscale shades and the reference construction type', async () => {
    for(const[title,solids,planes,rectangles]of[
      ['Demon horns',0,4,['9x14']],['Gothic horns',6,8,['12x14','6x13']],['Deer antlers',0,8,['8x15','12x12']],
    ] as const){
      const id=originalId(title),file=geometry(title),bones=file['minecraft:geometry'][0].bones,cubes=bones.flatMap((bone:any)=>bone.cubes)
      expect(cubes.filter((cube:any)=>cube.size.every((n:number)=>n>0)),title).toHaveLength(solids)
      const profiles=cubes.filter((cube:any)=>cube.size[2]===0)
      expect(profiles,title).toHaveLength(planes)
      expect([...new Set(profiles.map((cube:any)=>cube.uv.north.uv_size.map(Math.abs).join('x')))].sort()).toEqual([...rectangles].sort())
      expect(parseGeometry(file).filter(bone=>bone.part).map(bone=>bone.name)).toEqual(['head'])
      expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({draft:false,allowOutline:false})
      const pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),shades=new Set<number>()
      for(const cube of cubes)for(const face of Object.values(cube.uv) as any[]){
        const[x,y]=face.uv,[width,height]=face.uv_size
        for(let v=Math.min(y,y+height);v<Math.max(y,y+height);v++)for(let u=Math.min(x,x+width);u<Math.max(x,x+width);u++){
          const at=(v*128+u)*4
          if(!pixels[at+3])continue
          expect([128,168,208,248],title).toContain(pixels[at]);shades.add(pixels[at]!)
        }
      }
      expect(shades.size).toBeGreaterThanOrEqual(2)
      for(const profile of profiles.filter((cube:any)=>cube.name.endsWith('_0'))){
        const[x,y]=profile.uv.north.uv,[width,height]=profile.uv.north.uv_size
        for(let v=y;v<y+height;v++)for(let u=Math.min(x,x+width);u<Math.max(x,x+width);u++)expect(Boolean(pixels[(v*128+u)*4+3]&&pixels[(v*128+u+32)*4+3]),title).toBe(false)
      }
      const animation=parseAnimation(json(id,'export/animations.json'),'idle')!
      for(const name of animation.bones.keys())for(const time of[0,1.15,3.99])expect(poseBone(animation,name,time)).toEqual({position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]})
    }
  })
  it('joins the two antler planes at a shared opaque texel and a common rotation pivot', async () => {
    const id=originalId('Deer antlers'),bones=geometry('Deer antlers')['minecraft:geometry'][0].bones,pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer()
    const point=(cube:any,u:number,v:number)=>{
      const[x,y]=cube.uv.north.uv,[width,height]=cube.uv.north.uv_size
      return[cube.origin[0]+(u-x)/width*cube.size[0],cube.origin[1]+(1-(v-y)/height)*cube.size[1],cube.origin[2]]
    }
    for(const side of['left','right']){
      const joint=bones.find((bone:any)=>bone.name==='antler_'+side+'_branch'),stem=bones.find((bone:any)=>bone.name==='color_0_'+side+'_stem').cubes[0],branch=bones.find((bone:any)=>bone.name==='color_0_'+side+'_crown').cubes[0]
      expect(joint.parent).toBe('antler_'+side)
      for(const p of[point(stem,3.5,41.5),point(branch,.5,75.5)])for(let axis=0;axis<3;axis++)expect(p[axis]).toBeCloseTo(joint.pivot[axis],6)
    }
    expect(pixels[(41*128+3)*4+3]).toBe(255)
    expect(pixels[(75*128)*4+3]).toBe(255)
  })
  it('keeps the wheat planar and its mouth anchor fixed throughout the quiet sway', async () => {
    const id=originalId('Wheat in mouth'),file=geometry('Wheat in mouth'),model=file['minecraft:geometry'][0],cubes=model.bones.flatMap((bone:any)=>bone.cubes),animation=json(id,'export/animations.json')
    expect(model.description.identifier).toBe('geometry.spectra.original_wheat_in_mouth')
    expect(cubes).toHaveLength(2)
    for(const cube of cubes){expect(cube.size).toEqual([0,2,5.4]);expect(Object.keys(cube.uv)).toEqual(['west']);expect(cube.uv.west.uv_size).toEqual([16,5])}
    const pivot=model.bones.find((bone:any)=>bone.name==='wheat_sprig').pivot
    expect(cubes[0].origin[2]+cubes[0].size[2]).toBeCloseTo(pivot[2],6)
    expect(cubes[0].origin[1]+cubes[0].size[1]/2).toBeCloseTo(pivot[1],6)
    expect(pivot[2]).toBeGreaterThanOrEqual(-4.05);expect(pivot[2]).toBeLessThan(-3.9)
    const texture=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),clip=parseAnimation(animation,'idle')!
    expect(clip.length).toBe(16)
    expect(poseBone(clip,'wheat_sprig',16)).toEqual(poseBone(clip,'wheat_sprig',0))
    const frames=[0,1.15,3.5,9.3,15.99].map(time=>decorationRenderFaces({slot:'face',time,files:{'geometry.json':file,'animations.json':animation},textures:{'texture.png':{width:128,height:128,data:new Uint8ClampedArray(texture)}}},catalogPose('face'))[0]!.corners)
    const anchor=(corners:any[])=>[0,1,2].map(axis=>(corners[1][axis]+corners[3][axis])/2)
    for(const frame of frames)for(let axis=0;axis<3;axis++)expect(anchor(frame)[axis]).toBeCloseTo(anchor(frames[0]!)[axis]!,6)
    expect(frames[0]).not.toEqual(frames[2])
  })
  it('fits both pairs of glasses outside the hat layer and preserves the intended lens openings', async () => {
    for(const title of['Summer shades','Nerdy glasses']){
      const id=originalId(title),file=geometry(title),bones=file['minecraft:geometry'][0].bones,cubes=bones.flatMap((bone:any)=>bone.cubes),shell=cubes.find((cube:any)=>cube.name==='glasses_shell')
      expect(cubes).toHaveLength(2)
      expect(cubes.filter((cube:any)=>cube.size.every((n:number)=>n>0))).toHaveLength(1)
      expect(shell.origin[0]).toBeLessThan(-4.5);expect(shell.origin[0]+shell.size[0]).toBeGreaterThan(4.5);expect(shell.origin[2]).toBeLessThan(-4.5)
      expect(shell.uv.south).toBeUndefined()
      const pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer()
      for(const x of[4,13]){
        expect(pixels[(34*128+x)*4+3]).toBe(0)
        expect(pixels[(34*128+x+24)*4+3]).toBe(title==='Summer shades'?255:0)
      }
      expect(pixels[(33*128)*4+3]).toBe(255)
      expect(pixels[(49*128+24)*4+3]).toBe(255)
      const clip=parseAnimation(json(id,'export/animations.json'),'idle')!
      for(const time of[0,1.15,3.99])expect(poseBone(clip,'glasses',time)).toEqual({position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]})
    }
  })
  it('keeps the rebuilt face accessories on a four-shade palette with disjoint tint masks', async () => {
    for(const[title,width,height,offset]of[['Wheat in mouth',16,5,24],['Summer shades',18,6,24],['Nerdy glasses',18,6,24]] as const){
      const id=originalId(title),file=geometry(title),cubes=file['minecraft:geometry'][0].bones.flatMap((bone:any)=>bone.cubes),pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer()
      expect(parseGeometry(file).filter(bone=>bone.part).map(bone=>bone.name)).toEqual(['head'])
      expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({draft:false,allowOutline:false})
      for(let y=0;y<height;y++)for(let x=0;x<width;x++)expect(Boolean(pixels[((32+y)*128+x)*4+3]&&pixels[((32+y)*128+x+offset)*4+3]),title).toBe(false)
      for(const cube of cubes)for(const face of Object.values(cube.uv) as any[]){
        const[x,y]=face.uv,[w,h]=face.uv_size
        for(let v=Math.min(y,y+h);v<Math.max(y,y+h);v++)for(let u=Math.min(x,x+w);u<Math.max(x,x+w);u++)if(pixels[(v*128+u)*4+3])expect([128,168,208,248],title).toContain(pixels[(v*128+u)*4])
      }
    }
  })
  it('keeps the gas mask to four connected solids and leaves both eye openings clear', async () => {
    const id=originalId('Gas mask'),file=geometry('Gas mask'),bones=file['minecraft:geometry'][0].bones,cubes=bones.flatMap((bone:any)=>bone.cubes),straps=cubes.find((cube:any)=>cube.name==='mask_straps')
    expect(cubes).toHaveLength(4)
    expect(cubes.every((cube:any)=>cube.size.every((n:number)=>n>0))).toBe(true)
    expect(cubes.filter((cube:any)=>/^filter_(left|right)$/.test(cube.name))).toHaveLength(2)
    expect(straps.origin[0]).toBeLessThan(-4.5);expect(straps.origin[2]).toBeLessThan(-4.5)
    const pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),emissive=await sharp(`${root}/${id}/export/emissive.png`).ensureAlpha().raw().toBuffer()
    for(const x of[1,2,5,6])expect(pixels[(36*128+x)*4+3]).toBe(0)
    for(const cube of cubes)for(const face of Object.values(cube.uv) as any[]){
      const[x,y]=face.uv,[width,height]=face.uv_size
      for(let v=Math.min(y,y+height);v<Math.max(y,y+height);v++)for(let u=Math.min(x,x+width);u<Math.max(x,x+width);u++){
        const at=(v*128+u)*4
        if(pixels[at+3])expect([128,168,208,248]).toContain(pixels[at])
        expect(emissive[at+3]).toBe(0)
      }
    }
    for(const side of['left','right']){
      const filter=bones.find((bone:any)=>bone.name==='filter_'+side),cube=cubes.find((cube:any)=>cube.name==='filter_'+side)
      expect(filter.parent).toBe('gas_mask')
      expect(cube.origin[2]+cube.size[2]).toBeCloseTo(-4.4,6)
      expect(cube.origin[2]+cube.size[2]).toBeGreaterThan(straps.origin[2])
    }
  })
  it('keeps the three glowing eye shapes planar, pixel-sized and entirely emissive', async () => {
    for(const[title,expectedWidth,expectedHeight]of[['Wide glowing eyes',2,1],['Tall glowing eyes',1,2],['Big glowing eyes',2,2]] as const){
      const id=originalId(title),file=geometry(title),cubes=file['minecraft:geometry'][0].bones.flatMap((bone:any)=>bone.cubes)
      expect(cubes).toHaveLength(2)
      for(const cube of cubes){expect(cube.size).toEqual([8,8,0]);expect(Object.keys(cube.uv)).toEqual(['north']);expect(cube.origin[1]).toBe(23);expect(cube.origin[2]).toBeLessThan(-4);expect(cube.origin[2]).toBeGreaterThan(-4.1)}
      const pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),emissive=await sharp(`${root}/${id}/export/emissive.png`).ensureAlpha().raw().toBuffer(),left:number[][]=[]
      let glowing=0
      for(let y=0;y<8;y++)for(let x=0;x<8;x++){
        let visible=false
        for(const channel of[0,1]){
          const at=((32+y)*128+channel*24+x)*4
          expect(emissive.slice(at,at+4)).toEqual(pixels.slice(at,at+4))
          if(pixels[at+3]){glowing++;expect(visible).toBe(false);visible=true}
        }
        if(visible&&x<4)left.push([x,y])
      }
      expect(glowing).toBe(expectedWidth*expectedHeight*2)
      expect(Math.max(...left.map(p=>p[0]!))-Math.min(...left.map(p=>p[0]!))+1).toBe(expectedWidth)
      expect(Math.max(...left.map(p=>p[1]!))-Math.min(...left.map(p=>p[1]!))+1).toBe(expectedHeight)
      expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({draft:false,allowOutline:false})
    }
  })
  it('actually brightens the eye renders when their emissive texture is present', async () => {
    const texture=async(path:string)=>{const{data,info}=await sharp(path).ensureAlpha().raw().toBuffer({resolveWithObject:true});return{width:info.width,height:info.height,data:new Uint8ClampedArray(data)}}
    const skin=await texture('public/skins/makotopd-c99628852983.png')
    for(const title of['Wide glowing eyes','Tall glowing eyes','Big glowing eyes','Fire eyes','Enderman takeover']){
      const id=originalId(title),files={'geometry.json':geometry(title),'channels.json':json(id,'export/channels.json')},textures={'texture.png':await texture(`${root}/${id}/export/texture.png`)},source={slot:'face',files,textures,model:'slim' as const}
      const ordinary=renderCatalogDecoration(skin,source,256),glowing=renderCatalogDecoration(skin,{...source,textures:{...textures,'emissive.png':await texture(`${root}/${id}/export/emissive.png`)}},256)
      const light=(data:Uint8ClampedArray)=>data.reduce((sum,value,i)=>sum+(i%4===3?0:value),0)
      expect(light(glowing.data),title).toBeGreaterThan(light(ordinary.data))
    }
  })
  it('shows exactly one complete fire-eye frame at every boundary, without blending or a loop gap', async () => {
    const id=originalId('Fire eyes'),file=geometry('Fire eyes'),bones=file['minecraft:geometry'][0].bones,cubes=bones.flatMap((bone:any)=>bone.cubes),clip=parseAnimation(json(id,'export/animations.json'),'idle')!
    expect(clip.length).toBe(1);expect(clip.loop).toBe(true)
    expect(cubes).toHaveLength(16)
    expect(parseGeometry(file).filter(bone=>bone.part).map(bone=>bone.name)).toEqual(['head'])
    for(const cube of cubes){expect(cube.size).toEqual([8,6,0]);expect(Object.keys(cube.uv)).toEqual(['north']);expect(cube.uv.north.uv_size).toEqual([16,12]);expect(cube.origin[2]).toBeLessThan(-4.5)}
    const names=Array.from({length:8},(_,frame)=>'flame_frame_'+frame)
    for(const time of[...Array.from({length:100},(_,i)=>i/50),...Array.from({length:9},(_,i)=>i/8).flatMap(t=>[Math.max(0,t-.00001),t,t+.00001])]){
      const scales=names.map(name=>poseBone(clip,name,time)!.scale)
      expect(scales.filter(scale=>scale[0]===1),String(time)).toHaveLength(1)
      for(const scale of scales)expect([[0,0,0],[1,1,1]]).toContainEqual(scale)
      expect(scales[Math.floor((time%1)*8)]).toEqual([1,1,1])
    }
    const pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),emissive=await sharp(`${root}/${id}/export/emissive.png`).ensureAlpha().raw().toBuffer(),source=await sharp(`creator-examples/source-overrides/${id}/user-texture.png`).ensureAlpha().raw().toBuffer(),sourceGlow=await sharp(`creator-examples/source-overrides/${id}/user-emissive.png`).ensureAlpha().raw().toBuffer(),shapes=new Set<string>()
    for(let frame=0;frame<8;frame++){
      const shape:number[]=[]
      for(let y=0;y<12;y++)for(let x=0;x<16;x++){
        const top=64+Math.floor(frame/4)*12,left=frame%4*16,base=((top+y)*128+left+x)*4,core=base+24*128*4
        expect(Boolean(pixels[base+3]&&pixels[core+3])).toBe(false)
        const from=source[core+3]?core:base,painted=pixels[core+3]?core:base
        if(source[from+3]){expect(pixels.slice(painted,painted+4)).toEqual(source.slice(from,from+4));expect(emissive.slice(painted,painted+4)).toEqual(sourceGlow.slice(from,from+4))}
        else expect(pixels[base+3]!+pixels[core+3]!).toBe(0)
        for(const at of[base,core]){
          if(!pixels[at+3])expect(emissive[at+3]).toBe(0)
          if(pixels[at+3]){expect(pixels[at]).toBe(pixels[at+1]);expect(pixels[at]).toBe(pixels[at+2])}
        }
        shape.push(pixels[base+3]!+pixels[core+3]!)
      }
      shapes.add(shape.join(','))
    }
    expect(shapes.size).toBe(8)
    expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({draft:false,allowOutline:false})
  })
  it('makes Headless a pure visibility cosmetic and hides the editor head reference as well', () => {
    const id=originalId('Headless'),file=geometry('Headless'),bones=file['minecraft:geometry'][0].bones
    expect(bones).toHaveLength(1);expect(bones.flatMap((bone:any)=>bone.cubes)).toEqual([])
    expect(parseGeometry(file).flatMap(bone=>bone.positions)).toEqual([])
    expect(manifest.models.find((item:any)=>item.id===id)).toMatchObject({draft:false,channels:[],fixedTexture:true,allowOutline:false})
    expect(existsSync(`${root}/${id}/export/channels.json`)).toBe(false)
    const editor=json(id,id+'.bbmodel'),reference=editor.elements.find((element:any)=>element.name==='ref_head')
    expect(reference.export).toBe(false);expect(reference.visibility).toBe(false)
  })
  it('fits the Enderman replacement to the head and keeps its shadows just outside both torso skin layers', async () => {
    const id=originalId('Enderman takeover'),file=geometry('Enderman takeover'),cubes=file['minecraft:geometry'][0].bones.flatMap((bone:any)=>bone.cubes),head=cubes.find((cube:any)=>cube.name==='ender_head'),coat=cubes.find((cube:any)=>cube.name==='shoulder_shadows')
    expect(cubes).toHaveLength(3)
    expect(head.origin).toEqual([-4,24,-4]);expect(head.size).toEqual([8,8,8])
    expect(coat.origin[0]).toBeLessThan(-4.25);expect(coat.origin[0]+coat.size[0]).toBeGreaterThan(4.25)
    expect(coat.origin[2]).toBeLessThan(-2.25);expect(coat.origin[2]+coat.size[2]).toBeGreaterThan(2.25)
    expect(parseGeometry(file).filter(bone=>bone.part).map(bone=>bone.name)).toEqual(['root','head','body'])
    const pixels=await sharp(`${root}/${id}/export/texture.png`).ensureAlpha().raw().toBuffer(),emissive=await sharp(`${root}/${id}/export/emissive.png`).ensureAlpha().raw().toBuffer()
    for(let y=0;y<12;y++)for(let x=0;x<8;x++)expect(Boolean(pixels[((80+y)*128+x)*4+3])).toBe(y===0||y===1&&(x<2||x>=6)||y===2&&(x===0||x===7)||y===3&&x===7)
    for(let y=0;y<8;y++)for(let x=0;x<8;x++)expect(emissive[(y*128+32*128+x)*4+3]).toBe(y===4&&[1,2,5,6].includes(x)?255:0)
    const texture={width:128,height:128,data:new Uint8ClampedArray(pixels)},source={slot:'head',files:{'geometry.json':file},textures:{'texture.png':texture}}
    for(const model of['slim','classic'] as const){
      const faces=decorationRenderFaces({...source,model},catalogPose('head')),headFaces=faces.slice(0,6),ys=headFaces.flatMap(face=>face.corners.map(point=>point[1]))
      expect(Math.min(...ys)).toBe(24);expect(Math.max(...ys)).toBe(32)
      expect(headFaces.every(face=>face.joints?.some(joint=>joint.pivot[1]===24))).toBe(true)
    }
  })
  it('binds head pets to the head, and limb effects to both appropriate limbs', () => {
    for (const title of collection.head_pet) expect(geometry(title)['minecraft:geometry'][0].bones[0].name).toBe('head')
    for (const [titles, parts] of [[collection.arms, ['rightArm', 'leftArm']], [collection.shoes, ['rightLeg', 'leftLeg']]] as const) {
      for (const title of titles) for (const part of parts) expect(geometry(title)['minecraft:geometry'][0].bones.some((bone: any) => bone.name === part)).toBe(true)
    }
  })
  it('connects rotated tentacle segments at their actual model-space endpoints', () => {
    for (const [title, name, endpoints] of [
      ['Ender tentacles', 'arm_1_0_0', [[2.5, 20, 4.2], [6, 22, 4.2]]],
    ] as const) {
      const source = geometry(title), model = source['minecraft:geometry'][0]
      const cube = model.bones.flatMap((bone: any) => bone.cubes).find((cube: any) => cube.name === name)
      const parsed = parseGeometry({ ...source, 'minecraft:geometry': [{ ...model, bones: [{ name: 'root', cubes: [cube] }] }] })[0]!
      const centers = []
      for (let face = 0; face < parsed.positions.length; face += 12) centers.push([0, 1, 2].map(axis => [0, 1, 2, 3].reduce((sum, vertex) => sum + parsed.positions[face + vertex * 3 + axis]!, 0) / 4))
      for (const [x, y, z] of endpoints) expect(Math.min(...centers.map(point => Math.hypot(point[0]! - x, point[1]! - (24 - y), point[2]! - z)))).toBeLessThan(.08)
    }
  })
  it('keeps the painted fox tail behind the torso instead of rotating it through the skin', () => {
    const id = originalId('Fox tail')
    const faces = decorationRenderFaces({ slot: 'tail', files: { 'geometry.json': geometry('Fox tail'), 'animations.json': json(id, 'export/animations.json') }, textures: { 'texture.png': { width: 128, height: 128, data: new Uint8ClampedArray(128 * 128 * 4) } } }, catalogPose('tail'))
    expect(faces.length).toBeGreaterThan(0)
    expect(Math.max(...faces.flatMap(face => face.corners.map(point => point[2])))).toBeLessThan(-2.5)
  })
  it('declares actual head hiding, and rejects unsupported visibility instructions', async () => {
    for (const title of ['Headless', 'Enderman takeover']) expect(decorationHiddenParts(geometry(title))).toEqual(['head'])
    const bundle = json(originalId('Headless'), originalId('Headless') + '.spectra-cosmetic')
    bundle.files['geometry.json']['minecraft:geometry'][0].description.spectra_hidden_parts = ['cape']
    await expect(validateDecorationBundle(bundle)).rejects.toThrow('Invalid hidden player parts')
  })
  it('hides both skin layers while keeping attached cosmetics and other players visible', () => {
    const part = new Group() as Group & { innerLayer: Mesh, outerLayer: Mesh }
    part.innerLayer = new Mesh(); part.outerLayer = new Mesh(); part.outerLayer.visible = false
    const hat = new Group(); part.add(part.innerLayer, part.outerLayer, hat)
    const first = holdPlayerVisibility({ head: part }, geometry('Headless'))
    const second = holdPlayerVisibility({ head: part }, geometry('Enderman takeover'))
    expect(part.innerLayer.visible).toBe(false); expect(hat.visible).toBe(true); expect(part.visible).toBe(true)
    first.remove(); expect(part.innerLayer.visible).toBe(false)
    second.remove(); expect(part.innerLayer.visible).toBe(true); expect(part.outerLayer.visible).toBe(false)
    second.remove(); expect(part.innerLayer.visible).toBe(true)
    expect(new Mesh().visible).toBe(true)
  })
  it('makes footsteps remain in world space while companion-like particles follow the player', () => {
    const particles = (title: string) => json(originalId(title), 'particle/particle.json').particle_effect.components
    expect(particles('Fire footsteps')['minecraft:emitter_local_space'].position).toBe(false)
    const bees = geometry('Bee friends')['minecraft:geometry'][0].bones
    expect(bees.some((bone: any) => bone.name === 'bee_orbit' && bone.parent === 'root')).toBe(true)
    expect(bees.filter((bone: any) => /^bee_\d$/.test(bone.name))).toHaveLength(4)
    expect(particles('Snow particles')['minecraft:particle_motion_dynamic'].linear_acceleration[1]).toBeLessThan(0)
    expect(particles('Rising souls')['minecraft:particle_motion_dynamic'].linear_acceleration[1]).toBeGreaterThan(0)
  })
  it('renders actual native particle motion at different preview times', () => {
    const id = originalId('Rising souls'), definition = json(id, 'particle/particle.json')
    const source = { slot: 'particles', files: { 'particle.json': definition }, textures: { 'particle.png': { width: 32, height: 32, data: new Uint8ClampedArray(32 * 32 * 4) } } }
    const first = decorationRenderFaces({ ...source, time: 1.6 }, catalogPose('particles'))
    const later = decorationRenderFaces({ ...source, time: 2.1 }, catalogPose('particles'))
    expect(first.length).toBeGreaterThan(0)
    expect(first.map(face => face.corners)).not.toEqual(later.map(face => face.corners))
  })
})
