<script setup lang="ts">
import { DECORATION_CATEGORIES, DECORATION_SLOTS, type Decoration } from '~~/shared/utils/decorations'
import type { SkinAnimation } from '~/utils/mc/skin'
definePageMeta({ middleware: 'decorations', layout: 'account' })
useSeoMeta({ title: 'My wardrobe · Spectra' })
const route = useRoute()
const localePath = useLocalePath()
const { data: catalog } = await useFetch('/api/catalog/decorations')
const { data: wardrobe, error: loadError, refresh } = await useFetch('/api/catalog/decorations/wardrobe')
if (loadError.value?.statusCode === 401) await navigateTo({ path: localePath('/auth/login'), query: { next: route.fullPath } })
const wear = ref<string[]>([...(wardrobe.value?.wear || [])])
const activeSlot = ref('all')
const spin = ref(false)
const outline = ref(false)
const animation = ref<SkinAnimation>('none')
const saving = ref(false)
const message = ref('')
const failure = ref(false)
const skinUrl = ref('/skins/steve.png')
const skinModel = ref<'classic' | 'slim'>('classic')
onMounted(async () => {
  if (!wardrobe.value?.mcUsername) return
  try {
    const skin = await $fetch<{ skin: string | null, model: 'classic' | 'slim' }>('/api/mc-skin', { query: { q: wardrobe.value.mcUsername } })
    if (skin.skin) { skinUrl.value = skin.skin; skinModel.value = skin.model }
  } catch {}
})
const items = computed(() => catalog.value?.items || [])
const selected = computed(() => items.value.filter(item => wear.value.includes(item.id)))
const visible = computed(() => items.value.filter(item => activeSlot.value === 'all' || activeSlot.value === item.slot))
const changed = computed(() => [...wear.value].sort().join(',') !== [...(wardrobe.value?.wear || [])].sort().join(','))
function equip(item: Decoration) { wear.value = wear.value.includes(item.id) ? wear.value.filter(id => id !== item.id) : [...wear.value.filter(id => items.value.find(known => known.id === id)?.slot !== item.slot), item.id]; message.value = '' }
function trySelected() { const item = items.value.find(item => item.slug === route.query.try); if (item && !wear.value.includes(item.id)) equip(item) }
watch(() => route.query.try, trySelected, { immediate: true })
async function save() {
  saving.value = true; message.value = ''; failure.value = false
  try {
    const result = await $fetch('/api/catalog/decorations/wardrobe', { method: 'PUT', body: { wear: wear.value, revision: wardrobe.value?.revision || 0 } })
    if (wardrobe.value) wardrobe.value = { ...wardrobe.value, wear: result.wear, revision: result.revision }
    message.value = 'Your outfit has been saved.'
  }
  catch (error: any) { failure.value = true; message.value = error.data?.statusMessage || 'Your outfit could not be saved. Please try again.' }
  finally { saving.value = false }
}
async function reload() { await refresh(); wear.value = [...(wardrobe.value?.wear || [])]; message.value = '' }
</script>

<template>
  <div>
    <UiPageHeader title="My wardrobe" description="Try a new look. Make it yours."><UButton :to="localePath('/decorations')" variant="subtle" color="neutral" label="Explore decorations" icon="i-pixelarticons-sparkles" /></UiPageHeader>
    <div v-if="loadError" class="rounded-xl border border-panel-line bg-panel p-6"><p>Your wardrobe could not load.</p><UButton class="mt-4" label="Try again" @click="reload" /></div>
    <template v-else>
      <div class="wardrobe-workspace">
        <div class="wardrobe-stage"><ClientOnly><DecorationsPreview :cosmetics="selected" :skin-url="skinUrl" :model="skinModel" :spin="spin" :outline="outline" :animation="animation" :distance="49" /></ClientOnly><div class="wardrobe-controls"><button type="button" :aria-pressed="spin" @click="spin = !spin"><UIcon name="i-pixelarticons-reload" /><span>Rotate</span></button><button type="button" :aria-pressed="animation === 'walk'" @click="animation = animation === 'walk' ? 'none' : 'walk'"><UIcon name="i-pixelarticons-play" /><span>Walk</span></button><button type="button" :aria-pressed="outline" @click="outline = !outline"><UIcon name="i-pixelarticons-frame" /><span>Outline</span></button></div></div>
        <aside class="wardrobe-inspector"><h2>Your outfit</h2><p class="inspector-intro">Choose a decoration for each part of your character.</p><dl><div v-for="slot in DECORATION_SLOTS" :key="slot"><dt>{{ DECORATION_CATEGORIES.find(category => category.id === slot)?.label }}</dt><dd>{{ selected.find(item => item.slot === slot)?.title || 'None' }}<button v-if="selected.some(item => item.slot === slot)" type="button" :aria-label="`Remove ${slot} decoration`" @click="wear = wear.filter(id => items.find(item => item.id === id)?.slot !== slot)"><UIcon name="i-pixelarticons-close" /></button></dd></div></dl><button type="button" class="spectra-action save-outfit" :disabled="saving || !changed" @click="save">{{ saving ? 'Saving…' : 'Save outfit' }}</button><button v-if="changed" type="button" class="reset-outfit" @click="wear = [...(wardrobe?.wear || [])]">Discard changes</button><p v-if="message" role="status" :class="failure ? 'text-red-300' : 'text-emerald-300'" class="mt-4 text-sm leading-relaxed">{{ message }}</p><button v-if="failure" type="button" class="mt-3 text-sm text-primary underline" @click="reload">Reload saved outfit</button><NuxtLink v-if="wardrobe?.canPublish" :to="localePath('/dashboard/publish-decoration')" class="creator-link"><UIcon name="i-pixelarticons-upload" />Publish a decoration</NuxtLink></aside>
      </div>
      <section class="wardrobe-selection" aria-label="Choose decorations"><div class="wardrobe-filters"><button type="button" :aria-pressed="activeSlot === 'all'" @click="activeSlot = 'all'">All</button><button v-for="entry in DECORATION_CATEGORIES.filter(entry => entry.id !== 'all')" :key="entry.id" type="button" :aria-pressed="activeSlot === entry.id" @click="activeSlot = entry.id">{{ entry.label }}</button></div><div class="wardrobe-shelf"><button v-for="item in visible" :key="item.id" type="button" :aria-pressed="wear.includes(item.id)" @click="equip(item)"><span class="shelf-preview"><ClientOnly><DecorationsPreview :cosmetics="[item]" :skin-url="skinUrl" :model="skinModel" :yaw="item.slot === 'back' || item.slot === 'tail' ? 155 : -25" /></ClientOnly></span><span>{{ item.title }}</span><span class="shelf-status">{{ wear.includes(item.id) ? 'Equipped' : 'Try on' }}</span></button></div></section>
    </template>
  </div>
</template>

<style scoped>
.wardrobe-workspace { display: grid; grid-template-columns: minmax(0, 1fr) 300px; border: 1px solid #30363f; border-radius: 12px; overflow: hidden; background: #1d2025; }.wardrobe-stage { position: relative; height: 530px; }.wardrobe-controls { display: flex; justify-content: center; gap: 8px; position: absolute; bottom: 20px; inset-inline: 16px; }.wardrobe-controls button { display: inline-flex; align-items: center; gap: 8px; padding: 10px 12px; background: #282f37; border: 1px solid #3c4651; border-radius: 7px; cursor: pointer; font-size: 12px; }.wardrobe-controls button[aria-pressed=true] { background: #17333b; border-color: #258096; color: #54d6ee; }.wardrobe-inspector { padding: 28px 24px; background: #22262c; border-left: 1px solid #30363f; }.wardrobe-inspector h2 { font-size: 22px; font-weight: 600; letter-spacing: -.02em; }.inspector-intro { color: #b5bdc9; line-height: 1.7; font-size: 13px; margin: 12px 0 24px; }dl > div { margin-bottom: 18px; }dt { color: #aeb8c6; font-size: 12px; }dd { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 14px; margin-top: 5px; }dd button { display: flex; cursor: pointer; padding: 3px; color: #b5bdc9; }.save-outfit { width: 100%; background: #1d6375; border-color: #31899f; margin-top: 7px; }.reset-outfit { display: block; margin: 16px auto 0; font-size: 12px; color: #b5bdc9; cursor: pointer; }.creator-link { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #4cd2ec; margin-top: 24px; }.wardrobe-selection { margin-top: 26px; }.wardrobe-filters { display: flex; gap: 8px; overflow-x: auto; margin-bottom: 18px; }.wardrobe-filters button { white-space: nowrap; padding: 9px 13px; border: 1px solid #343c46; border-radius: 7px; font-size: 13px; color: #b5bdc9; cursor: pointer; }.wardrobe-filters button[aria-pressed=true] { background: #17333b; border-color: #276173; color: #4cd2ec; }.wardrobe-shelf { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }.wardrobe-shelf > button { display: flex; flex-direction: column; min-width: 0; padding: 0 12px 14px; background: #1d2025; border: 1px solid #30363f; border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 600; }.wardrobe-shelf > button[aria-pressed=true] { border-color: #26badb; background: #1a2e36; }.shelf-preview { display: block; width: 100%; height: 180px; pointer-events: none; }.shelf-status { margin-top: 7px; font-size: 11px; font-weight: 400; color: #b5bdc9; }@media (max-width: 800px) { .wardrobe-workspace { grid-template-columns: 1fr; }.wardrobe-inspector { border-left: 0; border-top: 1px solid #30363f; }.wardrobe-stage { height: 440px; }.wardrobe-shelf { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
