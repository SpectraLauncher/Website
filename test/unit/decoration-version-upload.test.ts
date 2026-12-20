import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as three from 'three'
import VersionEditor from '../../app/components/decorations/VersionEditor.vue'
import { readVersionUpload } from '../../app/lib/decorations/versionUpload'
import { wearCosmetic, type SkinParts } from '../../app/lib/decorations/cosmeticModel'
import { decorationCapabilities, decorationLook } from '../../shared/utils/decoration-options'

const root = 'server/assets/cosmetics/wisp/'
const files = Object.fromEntries(['geometry.json','animations.json','channels.json','texture.png','emissive.png'].map(name=>[name,name.endsWith('.png')?readFileSync(root+name).toString('base64'):JSON.parse(readFileSync(root+name,'utf8'))]))
const item = { id:'wisp', projectId:'p', builtinId:'wisp', title:'Wisp', slug:'wisp', slot:'companion' as const, priceMinor:599, currency:'EUR', status:'published' as const, channels:files['channels.json'] }
const bundle = { format:1 as const, slot:'companion' as const, files, allowOutline:false }
const current = { sha512:'a'.repeat(128), number:'1.0.0', nextNumber:'1.0.1', bundle, versions:[{number:'1.0.0',changelog:'First version',sha512:'a'.repeat(128)}] }

beforeEach(()=>{
  for(const name of ['ref','shallowRef','computed','watch','onBeforeUnmount'] as const) vi.stubGlobal(name,vue[name])
  vi.stubGlobal('onMounted',vue.onServerPrefetch)
})
afterEach(()=>{ vi.restoreAllMocks();vi.unstubAllGlobals() })

describe('decoration replacement uploads',()=>{
  it('reads a full bundle or a partial JSON and PNG replacement',async()=>{
    expect(await readVersionUpload([new File([JSON.stringify(bundle)],'wisp.spectra-cosmetic')])).toEqual({bundle})
    expect(await readVersionUpload([new File([JSON.stringify(files['geometry.json'])],'geometry.json'),new File([Buffer.from(files['texture.png'],'base64')],'texture.png')])).toEqual({files:{'geometry.json':files['geometry.json'],'texture.png':files['texture.png']}})
  })
  it('rejects duplicate names, mixed bundle/file uploads, unsupported and oversized files',async()=>{
    for(const input of [[],[new File(['{}'],'a.js')],[new File(['{}'],'x.json'),new File(['{}'],'x.json')],[new File(['{}'],'wisp.spectra-cosmetic'),new File(['{}'],'geometry.json')],[new File([new Uint8Array(4_194_305)],'texture.png')]]) await expect(readVersionUpload(input)).rejects.toThrow()
  })
  it('uses the replacement tint declarations for a built-in model while retaining Wisp’s saved color key',()=>{
    const updated={...item,channels:[{label:'Body',default:'#ff8800'},{label:'Eyes',default:'#ffffff'}],allowOutline:false}
    expect(decorationCapabilities(updated).colors.map(c=>[c.id,c.label,c.default])).toEqual([['glow','Body','#ff8800'],['color_1','Eyes','#ffffff']])
    expect(decorationLook(updated,{colors:{glow:'#aa2255'}})).toEqual({tints:['#aa2255','#ffffff']})
    expect(decorationCapabilities({...updated,side:'right'}).sides).toEqual(['right','left'])
  })
  it('renders the update form with a bundle download, file replacement controls, version history and a disabled first validation',async()=>{
    vi.stubGlobal('$fetch',vi.fn(async()=>current))
    const app=vue.createSSRApp(VersionEditor,{item})
    app.component('UButton',(_,ctx)=>vue.h('button',{disabled:ctx.attrs.disabled,type:ctx.attrs.type},String(ctx.attrs.label)))
    app.component('UFileUpload',(_,ctx)=>vue.h('div',{'data-upload-accept':ctx.attrs.accept},String(ctx.attrs.label)))
    app.component('UFormField',(_,ctx)=>vue.h('label',{},[String(ctx.attrs.label),ctx.slots.default?.()]))
    for(const name of ['UInput','UTextarea','UCheckbox','USwitch','UBadge','ClientOnly'])app.component(name,{render:()=>null})
    const html=await renderToString(app)
    expect(html).toContain('Drop corrected files here');expect(html).toContain('Download current bundle')
    expect(html).toContain('Version history');expect(html).toContain('geometry.json');expect(html).toContain('Version number')
    expect(html).toContain('<button disabled type="submit">Validate &amp; preview</button>')
    expect(html).not.toContain('Publish new version')
  })
  it('loads a validated in-memory model preview without publishing or fetching any candidate files',async()=>{
    const fetch=vi.fn(()=>{throw Error('Candidate files must stay in memory')});vi.stubGlobal('fetch',fetch)
    const load=vi.spyOn(three.TextureLoader.prototype,'loadAsync').mockImplementation(async(url:any)=>{expect(url).toMatch(/^data:image\/png;base64,/);return new three.Texture()})
    const skin=new three.Group() as SkinParts
    for(const part of ['head','body','cape','rightArm','leftArm','rightLeg','leftLeg'] as const){ skin[part]=new three.Group();skin.add(skin[part]) }
    const worn=await wearCosmetic({...item,previewBundle:{sha512:'b'.repeat(128),bundle}},skin)
    worn.update(1.5)
    let meshes=0;skin.traverse(object=>{if(object instanceof three.Mesh)meshes++})
    expect(meshes).toBeGreaterThan(0)
    expect(load).toHaveBeenCalledTimes(2);expect(fetch).not.toHaveBeenCalled()
    worn.remove()
    expect(skin.children).toHaveLength(7)
  })
  it('previews particle definitions in memory and releases their temporary texture on close',async()=>{
    const fetch=vi.fn(()=>{throw Error('Candidate files must stay in memory')});vi.stubGlobal('fetch',fetch)
    const texture=new three.Texture(),dispose=vi.spyOn(texture,'dispose')
    vi.spyOn(three.TextureLoader.prototype,'loadAsync').mockResolvedValue(texture)
    const particleRoot='server/assets/cosmetics/stardust_aura/'
    const particleFiles={'particle.json':JSON.parse(readFileSync(particleRoot+'particle.json','utf8')),'particle.png':readFileSync(particleRoot+'particle.png').toString('base64')}
    const skin=new three.Group() as SkinParts
    const worn=await wearCosmetic({id:'candidate-particles',slot:'particles',previewBundle:{sha512:'c'.repeat(128),bundle:{format:1,slot:'particles',files:particleFiles}}},skin)
    worn.update(2);expect(skin.children.length).toBeGreaterThan(0)
    worn.remove();expect(dispose).toHaveBeenCalledOnce();expect(fetch).not.toHaveBeenCalled()
  })
})
