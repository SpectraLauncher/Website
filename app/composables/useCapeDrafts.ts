import { CAPE_UPLOAD_HASH, type CapeDesign } from '../../shared/utils/cape-design'

interface CapeDraft { image: string, width: number, height: number, saved?: boolean }
const STORAGE = 'spectra-cape-draft-v1'

export function useCapeDrafts() {
  const drafts = useState<Record<string, CapeDraft>>('cape-drafts', () => ({}))
  onMounted(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE) ?? 'null')
      if (saved && /^[a-f0-9]{128}$/.test(saved.hash) && !drafts.value[saved.hash] && typeof saved.image === 'string' && saved.image.startsWith('data:image/png;base64,') && saved.image.length < 5_600_000) drafts.value = { ...drafts.value, [saved.hash]: saved }
    } catch {}
  })
  async function remember(image: string, width: number, height: number) {
    const bytes = Uint8Array.from(atob(image.split(',')[1]!), character => character.charCodeAt(0))
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-512', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('')
    const entry = { image, width, height }
    drafts.value = { ...Object.fromEntries(Object.entries(drafts.value).slice(-3)), [hash]: entry }
    try { sessionStorage.setItem(STORAGE, JSON.stringify({ hash, ...entry })) } catch {}
    return hash
  }
  async function persist(items: { cape?: CapeDesign, settings?: { cape?: string } }[]) {
    for (const item of items) {
      const hash = item.cape?.custom && item.settings?.cape?.match(CAPE_UPLOAD_HASH)?.[1]
      const draft = hash && drafts.value[hash]
      if (!draft || draft.saved) continue
      const result = await $fetch('/api/catalog/decorations/capes', { method: 'POST', body: { image: draft.image.split(',')[1] } })
      if (result.hash !== hash) throw new Error('The uploaded image changed. Please select it again.')
      draft.saved = true
      try { if (JSON.parse(sessionStorage.getItem(STORAGE) ?? 'null')?.hash === hash) sessionStorage.removeItem(STORAGE) } catch {}
    }
  }
  return { drafts, remember, persist }
}
