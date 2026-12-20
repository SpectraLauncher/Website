import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useUserSuggestions } from '../../app/composables/useUserSuggestions'

const makoto={id:'a',username:'MakotoPD',name:'Patryk',image:'/avatar/a.png'}
const patryk={id:'b',username:'patryk',name:'Patryk',image:'/avatar/b.png'}
let scopes:ReturnType<typeof effectScope>[]=[]
beforeEach(()=>vi.useFakeTimers())
afterEach(()=>{ for(const scope of scopes)scope.stop();scopes=[];vi.useRealTimers();vi.unstubAllGlobals() })
function setup(text='',enabled=true){
  const scope=effectScope(),value=ref(text),active=ref(enabled);scopes.push(scope)
  return{value,active,scope,...scope.run(()=>useUserSuggestions(value,active))!}
}
describe('user suggestions',()=>{
  it('only searches after two characters and a 250ms typing pause',async()=>{
    const fetch=vi.fn(async()=>({users:[makoto]}));vi.stubGlobal('$fetch',fetch)
    const input=setup('m');await vi.advanceTimersByTimeAsync(500);expect(fetch).not.toHaveBeenCalled()
    input.value.value='ma';await nextTick();await vi.advanceTimersByTimeAsync(249);expect(fetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(fetch).toHaveBeenCalledWith('/api/users',{query:{q:'ma'},signal:expect.any(AbortSignal),timeout:5000})
    expect(input.users.value).toEqual([makoto]);expect(input.loading.value).toBe(false)
  })
  it('debounces rapid changes and does not search disabled or closed fields',async()=>{
    const fetch=vi.fn(async()=>({users:[patryk]}));vi.stubGlobal('$fetch',fetch)
    const input=setup('pa',false);await vi.advanceTimersByTimeAsync(500);expect(fetch).not.toHaveBeenCalled()
    input.active.value=true;await nextTick();await vi.advanceTimersByTimeAsync(100)
    input.value.value='pat';await nextTick();await vi.advanceTimersByTimeAsync(249);expect(fetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1);expect(fetch).toHaveBeenCalledOnce()
    input.active.value=false;input.value.value='ma';await nextTick();await vi.advanceTimersByTimeAsync(500)
    expect(fetch).toHaveBeenCalledOnce();expect(input.users.value).toEqual([])
  })
  it('aborts old requests and ignores responses for a previous username',async()=>{
    let resolveOld:(value:unknown)=>void=()=>{}
    const fetch=vi.fn().mockImplementationOnce(()=>new Promise(resolve=>{resolveOld=resolve})).mockResolvedValueOnce({users:[patryk]})
    vi.stubGlobal('$fetch',fetch)
    const input=setup('ma');await vi.advanceTimersByTimeAsync(250)
    const signal=fetch.mock.calls[0]![1].signal
    input.value.value='pa';await nextTick();expect(signal.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(250);expect(input.users.value).toEqual([patryk])
    resolveOld({users:[makoto]});await Promise.resolve();await nextTick()
    expect(input.users.value).toEqual([patryk])
  })
  it('keeps the typed name usable when suggestions fail and recovers on the next search',async()=>{
    const fetch=vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({users:[patryk,{...makoto,username:null}]})
    vi.stubGlobal('$fetch',fetch)
    const input=setup('ma');await vi.advanceTimersByTimeAsync(250)
    expect(input.failed.value).toBe(true);expect(input.value.value).toBe('ma');expect(input.loading.value).toBe(false)
    input.value.value='pat';await nextTick();await vi.advanceTimersByTimeAsync(250)
    expect(input.failed.value).toBe(false);expect(input.users.value).toEqual([patryk])
  })
  it('cancels work on unmount and never searches an oversized username',async()=>{
    const fetch=vi.fn(async()=>({users:[]}));vi.stubGlobal('$fetch',fetch)
    const input=setup('pa');input.scope.stop();await vi.advanceTimersByTimeAsync(500);expect(fetch).not.toHaveBeenCalled()
    setup('a'.repeat(31));await vi.advanceTimersByTimeAsync(500);expect(fetch).not.toHaveBeenCalled()
  })
})
