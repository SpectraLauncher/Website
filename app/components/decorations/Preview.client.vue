<script setup lang="ts">
import type { CosmeticSelection } from '~/lib/decorations/cosmeticModel'
import type { SkinAnimation, SkinModel } from '~/utils/mc/skin'
import { loadPlainCanvas, loadSkinCanvas } from '~/utils/mc/skinCanvas'
import { isMinecraftCapeUrl } from '~/lib/decorations/cape'
import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'
import { CAPE_UPLOAD_HASH, decorationCapeUrl } from '~~/shared/utils/cape-design'

const props = withDefaults(defineProps<{ cosmetics: CosmeticSelection[], yaw?: number, spin?: boolean, outline?: boolean, skinUrl?: string, playerName?: string, capeUrl?: string | null, model?: SkinModel, animation?: SkinAnimation, distance?: number, fit?: boolean, presentation?: { id: string, key: number } | null }>(), { yaw: -25, spin: false, outline: false, skinUrl: DEFAULT_DECORATION_PLAYER.skin, playerName: DEFAULT_DECORATION_PLAYER.name, model: DEFAULT_DECORATION_PLAYER.model, animation: 'none', distance: 47, fit: false, presentation: null })
const skin = shallowRef<HTMLCanvasElement | null>(null)
const cape = shallowRef<HTMLCanvasElement | null>(null)
const error = ref('')
const near = ref(false)
const attempt = ref(0)
const host = ref<HTMLElement>()
let visibility: IntersectionObserver | undefined
let generation = 0
let capeGeneration = 0
const hasCapeOverlay = computed(() => props.cosmetics.some(item => typeof item !== 'string' && item.slot === 'cape'))
const customCape = computed(() => props.cosmetics.find(item => typeof item !== 'string' && item.slot === 'cloak'))
const { drafts } = useCapeDrafts()
const customCapeImage = computed(() => {
  const item = customCape.value
  if (!item || typeof item === 'string') return null
  if (item.previewBundle) return `data:image/png;base64,${item.previewBundle.bundle.files['texture.png']}`
  const hash = item.settings?.cape?.match(CAPE_UPLOAD_HASH)?.[1]
  return (hash && drafts.value[hash]?.image) || decorationCapeUrl(item, item.settings?.cape)
})

async function loadCape() {
  const current = ++capeGeneration
  if (customCape.value && typeof customCape.value !== 'string') {
    const url = customCapeImage.value
    if (!url) return
    try {
      const canvas = await loadPlainCanvas(url)
      if (current === capeGeneration) { cape.value = canvas; error.value = '' }
    } catch { if (current === capeGeneration) error.value = 'The cape image could not load. Please try again.' }
    return
  }
  cape.value = null
  if (!hasCapeOverlay.value) return
  try {
    const url = props.capeUrl === undefined ? (await $fetch<{ cape: string | null }>('/api/mc-skin', { query: { q: props.playerName }, timeout: 8000 })).cape : props.capeUrl
    if (!isMinecraftCapeUrl(url)) return
    const canvas = await loadPlainCanvas(url)
    if (current === capeGeneration) cape.value = canvas
  } catch {}
}

async function loadSkin() {
  const current = ++generation
  error.value = ''
  try {
    const canvas = await loadSkinCanvas(props.skinUrl)
    if (current !== generation) return
    skin.value = canvas
    attempt.value++
  } catch { if (current === generation) error.value = 'The preview could not load.' }
}
onMounted(loadSkin)
function retry() { void loadSkin(); void loadCape() }
watch(host, el => {
  visibility?.disconnect()
  if (!el || near.value) return
  const bounds = el.getBoundingClientRect()
  near.value = bounds.width > 0 && bounds.height > 0 && bounds.top < window.innerHeight + 120 && bounds.bottom > -120
  if (near.value) return
  visibility = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return
    near.value = true
    visibility?.disconnect()
  }, { rootMargin: '120px' })
  visibility.observe(el)
}, { immediate: true, flush: 'post' })
watch(() => props.skinUrl, loadSkin)
watch([() => props.playerName, () => props.capeUrl, hasCapeOverlay, customCapeImage], loadCape, { immediate: true })
onBeforeUnmount(() => { generation++; capeGeneration++; visibility?.disconnect() })
</script>

<template>
  <div ref="host" class="decoration-preview" role="img" :aria-label="`Animated 3D preview${cosmetics.length ? ': ' + cosmetics.map(item => typeof item === 'string' ? item : item.id).join(', ').replaceAll('_', ' ') : ''}. Drag to rotate.`">
    <SkinViewer v-if="skin && near" :key="attempt" :skin="skin" :cape="cape" :model="model" :cosmetics="cosmetics" :yaw="yaw" :spin="spin" :outline="outline" :animation="animation" :travel="animation === 'walk'" :distance="distance" :fit="fit" :presentation="presentation" transparent class="size-full!" @preview-error="error = $event" />
    <div v-if="error" class="preview-message" role="status">{{ error }} <button type="button" class="underline" @click="retry">Try again</button></div>
    <div v-else-if="!skin" class="preview-message" role="status">Loading 3D preview…</div>
  </div>
</template>

<style scoped>
.decoration-preview { position: relative; min-width: 0; height: 100%; }
.preview-message { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 16px; color: #b8bec7; font-size: 13px; text-align: center; }
</style>
