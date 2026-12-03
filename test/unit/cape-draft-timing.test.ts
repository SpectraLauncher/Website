import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { shallowRef } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCapeDrafts } from '../../app/composables/useCapeDrafts'

const image = 'data:image/png;base64,' + readFileSync('creator-examples/capes/custom_cape/texture.png').toString('base64')
const hash = createHash('sha512').update(Buffer.from(image.split(',')[1]!, 'base64')).digest('hex')
const fetch = vi.fn(), session = new Map<string, string>(), state = new Map<string, ReturnType<typeof shallowRef>>()
const cape = { custom: true, presets: [{ id: 'forest', label: 'Forest', width: 22, height: 17 }] }
beforeEach(() => {
  session.clear(); state.clear(); fetch.mockReset()
  vi.stubGlobal('$fetch', fetch)
  vi.stubGlobal('useState', (key: string, initial: () => unknown) => { if (!state.has(key)) state.set(key, shallowRef(initial())); return state.get(key) })
  vi.stubGlobal('onMounted', (callback: () => void) => callback())
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => session.get(key) ?? null, setItem: (key: string, value: string) => session.set(key, value), removeItem: (key: string) => session.delete(key) })
})
afterEach(() => vi.unstubAllGlobals())

describe('when the custom cape leaves the browser', () => {
  it('prepares and remembers a crop locally without sending any request', async () => {
    const draft = useCapeDrafts()
    expect(await draft.remember(image, 22, 17)).toBe(hash)
    expect(draft.drafts.value[hash]?.image).toBe(image)
    expect(session.size).toBe(1)
    expect(fetch).not.toHaveBeenCalled()
  })
  it('uploads only when the wardrobe save calls persist and sends only the cropped PNG', async () => {
    const draft = useCapeDrafts()
    await draft.remember(image, 22, 17)
    fetch.mockResolvedValue({ hash, width: 22, height: 17 })
    await draft.persist([{ cape, settings: { cape: 'upload:' + hash } }])
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/catalog/decorations/capes', { method: 'POST', body: { image: image.split(',')[1] } })
    expect(session.size).toBe(0)
    await draft.persist([{ cape, settings: { cape: 'upload:' + hash } }])
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('keeps an unsaved crop across the sign-in page and leaves presets on the server', async () => {
    await useCapeDrafts().remember(image, 22, 17)
    state.clear()
    const reloaded = useCapeDrafts()
    expect(reloaded.drafts.value[hash]?.image).toBe(image)
    await reloaded.persist([{ cape, settings: { cape: 'forest' } }])
    expect(fetch).not.toHaveBeenCalled()
  })
  it('keeps a failed upload available for retry', async () => {
    const draft = useCapeDrafts()
    await draft.remember(image, 22, 17)
    fetch.mockRejectedValueOnce(new Error('R2 offline'))
    await expect(draft.persist([{ cape, settings: { cape: 'upload:' + hash } }])).rejects.toThrow('R2 offline')
    expect(draft.drafts.value[hash]?.saved).not.toBe(true)
    fetch.mockResolvedValue({ hash, width: 22, height: 17 })
    await draft.persist([{ cape, settings: { cape: 'upload:' + hash } }])
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
