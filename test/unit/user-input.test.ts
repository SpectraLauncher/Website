import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import UserInput from '../../app/components/account/UserInput.vue'

beforeEach(()=>{
  for(const name of ['ref','shallowRef','computed','watch'] as const)vi.stubGlobal(name,vue[name])
  vi.stubGlobal('useI18n',()=>({t:(key:string)=>key}))
  vi.stubGlobal('useAuthSession',()=>vue.ref({data:{user:{id:'me',username:'MakotoPD',name:'Patryk',image:'/avatar/me.png'}}}))
})
afterEach(()=>vi.unstubAllGlobals())
async function render(modelValue='ma',disabled=false){
  const update=vi.fn(),submit=vi.fn();let attrs:Record<string,any>={}
  const app=vue.createSSRApp(UserInput,{modelValue,disabled,'aria-label':'Badge recipient','onUpdate:modelValue':update,onSubmit:submit})
  app.component('UInputMenu',vue.defineComponent({props:{mode:String,valueKey:String,items:Array,ignoreFilter:Boolean,disabled:Boolean,modelValue:String},setup(props,{attrs:passed,slots}){attrs={...passed,...props};return()=>vue.h('div',{role:'combobox','aria-label':passed['aria-label']},[slots.leading?.(),slots.empty?.()])}}))
  app.component('UIcon',{render:()=>null});app.component('UAvatar',{render:()=>null})
  const html=await renderToString(app)
  return{attrs,html,update,submit}
}
describe('avatar username input',()=>{
  it('offers the current account and its avatar for badge or decoration grants',async()=>{
    const {attrs,html}=await render()
    expect(attrs.mode).toBe('autocomplete');expect(attrs.valueKey).toBe('username')
    expect(attrs.items).toMatchObject([{id:'me',username:'MakotoPD',avatar:{src:'/avatar/me.png',alt:'MakotoPD',size:'2xs'}}])
    expect(html).toContain('aria-label="Badge recipient"')
    expect(attrs.ignoreFilter).toBe(true)
  })
  it('updates the nick without granting anything when a suggestion is selected',async()=>{
    const {attrs,update,submit}=await render()
    attrs['onUpdate:modelValue']('MakotoPD')
    expect(update).toHaveBeenCalledExactlyOnceWith('MakotoPD');expect(submit).not.toHaveBeenCalled()
    const preventDefault=vi.fn()
    attrs.onKeydown({key:'Enter',defaultPrevented:false,target:{getAttribute:()=> 'active-option'},preventDefault})
    expect(preventDefault).toHaveBeenCalledOnce();expect(submit).not.toHaveBeenCalled()
  })
  it('still supports manual usernames, disabled fields and explicit Enter submission',async()=>{
    expect((await render('new-person',true)).attrs.disabled).toBe(true)
    const {attrs,update,submit}=await render('new-person')
    expect(attrs.items).toEqual([])
    attrs['onUpdate:modelValue']('another-person');expect(update).toHaveBeenCalledWith('another-person')
    attrs.onKeydown({key:'Enter',defaultPrevented:false,target:{getAttribute:()=>null}})
    expect(submit).toHaveBeenCalledOnce()
  })
  it('uses the picker in all seven account-selection fields while keeping account-name editors as text inputs',()=>{
    for(const file of ['app/pages/admin/index.vue','app/pages/admin/decorations.vue','app/components/decorations/AdminOwners.vue','app/components/admin/StaffInvites.vue','app/components/project/Members.vue','app/pages/[type]/[slug]/settings/members.vue','app/pages/org/[slug]/settings/members.vue'])expect(readFileSync(file,'utf8'),file).toContain('<AccountUserInput')
    expect(readFileSync('app/pages/dashboard/settings.vue','utf8')).toContain('<UInput v-model="profile.username"')
  })
})
