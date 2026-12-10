<script setup lang="ts">
import { decorationPrice, decorationWearable, DECORATION_CATEGORIES, DECORATION_SLOTS, type Decoration } from '~~/shared/utils/decorations'
import { isConfigurable, readDecorationSettings, sameDecorationSettings, type DecorationSettings } from '~~/shared/utils/decoration-options'
import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'
import type { SkinAnimation } from '~/utils/mc/skin'
definePageMeta({ middleware: 'decorations', layout: 'account' })
useSeoMeta({ title: 'My wardrobe · Spectra' })
const route = useRoute()
const localePath = useLocalePath()
const { data: catalog, error: catalogError, refresh: refreshCatalog, status: catalogStatus } = await useFetch('/api/catalog/decorations')
const { data: wardrobe, error: loadError, refresh } = await useFetch('/api/catalog/decorations/wardrobe')
if (loadError.value?.statusCode === 401) await navigateTo({ path: localePath('/auth/login'), query: { next: route.fullPath } })
const checkout = usePaddleCheckout(() => refresh())
const wear = ref<string[]>([...(wardrobe.value?.wear || [])])
const settings = ref<Record<string, DecorationSettings>>({ ...(wardrobe.value?.settings || {}) })
const editing = ref<string | null>(null)
const presentation = ref<{ id: string, key: number } | null>(null)
const activeSlot = ref('all')
const spin = ref(false)
const animation = ref<SkinAnimation>('none')
const saving = ref(false)
const message = ref('')
const failure = ref(false)
const skinUrl = ref(DEFAULT_DECORATION_PLAYER.skin)
const capeDrafts = useCapeDrafts()
const capeUrl = ref<string | null>()
const skinModel = ref<'classic' | 'slim'>(DEFAULT_DECORATION_PLAYER.model)
onMounted(async () => {
  if (!wardrobe.value?.mcUsername) return
  try {
    const skin = await $fetch<{ skin: string | null, cape: string | null, model: 'classic' | 'slim' }>('/api/mc-skin', { query: { q: wardrobe.value.mcUsername } })
    if (skin.skin) { skinUrl.value = skin.skin; skinModel.value = skin.model; capeUrl.value = skin.cape }
  } catch {}
})
const items = computed(() => catalog.value?.items || [])
const selected = computed(() => items.value.filter(item => wear.value.includes(item.id)))
const worn = computed(() => selected.value.map(item => ({ ...item, settings: settings.value[item.id] })))
const ownedIds = computed(() => wardrobe.value?.owned ?? [])
const forSale = (item: Decoration) => !decorationWearable(item, ownedIds.value)
/** Paid decorations being tried on that the account has not bought: the outfit cannot be saved with them. */
const locked = computed(() => selected.value.filter(forSale))
const visible = computed(() => items.value.filter(item => activeSlot.value === 'all' || activeSlot.value === item.slot))
const changed = computed(() => [...wear.value].sort().join(',') !== [...(wardrobe.value?.wear || [])].sort().join(',')
  || wear.value.some(id => !sameDecorationSettings(settings.value[id], wardrobe.value?.settings?.[id])))
const customized = computed(() => selected.value.some(item => Object.keys(settings.value[item.id] || {}).length))
const slotLabel = (slot: string) => DECORATION_CATEGORIES.find(category => category.id === slot)?.label
let presented = 0

function present(item: Decoration) { presentation.value = { id: item.id, key: ++presented } }
function equip(item: Decoration) {
  message.value = ''
  if (wear.value.includes(item.id)) {
    remove(item.slot)
    return
  }
  wear.value = [...wear.value.filter(id => items.value.find(known => known.id === id)?.slot !== item.slot), item.id]
  if (editing.value && !wear.value.includes(editing.value)) editing.value = null
  present(item)
}
function remove(slot: string) {
  wear.value = wear.value.filter(id => items.value.find(item => item.id === id)?.slot !== slot)
  if (editing.value && !wear.value.includes(editing.value)) editing.value = null
  message.value = ''
}
function setOptions(id: string, value: DecorationSettings) {
  settings.value = { ...settings.value, [id]: value }
  message.value = ''
}
function trySelected() {
  const item = items.value.find(item => item.slug === route.query.try)
  if (!item) return
  if (typeof route.query.options === 'string') {
    try { setOptions(item.id, readDecorationSettings(item, JSON.parse(route.query.options))) }
    catch {}
  }
  if (!wear.value.includes(item.id)) equip(item)
  else present(item)
  if (isConfigurable(item)) editing.value = item.id
}
watch(() => route.query.try, trySelected, { immediate: true })
function discard() {
  wear.value = [...(wardrobe.value?.wear || [])]
  settings.value = { ...(wardrobe.value?.settings || {}) }
  editing.value = null
  message.value = ''
}
async function save() {
  saving.value = true; message.value = ''; failure.value = false
  try {
    await capeDrafts.persist(worn.value)
    const result = await $fetch('/api/catalog/decorations/wardrobe', {
      method: 'PUT',
      body: { wear: wear.value, revision: wardrobe.value?.revision || 0, settings: Object.fromEntries(wear.value.filter(id => Object.keys(settings.value[id] || {}).length).map(id => [id, settings.value[id]])) },
    })
    if (wardrobe.value) wardrobe.value = { ...wardrobe.value, wear: result.wear, revision: result.revision, settings: result.settings }
    settings.value = { ...settings.value, ...result.settings }
    message.value = 'Your outfit has been saved.'
  }
  catch (error: any) { failure.value = true; message.value = error.data?.statusMessage || 'Your outfit could not be saved. Please try again.' }
  finally { saving.value = false }
}
async function reload() { await refresh(); discard(); failure.value = false }
</script>

<template>
  <div>
    <UiPageHeader title="My wardrobe" description="Try a new look. Make it yours."><UButton :to="localePath('/decorations')" variant="subtle" color="neutral" label="Explore decorations" icon="i-pixelarticons-sparkles" /></UiPageHeader>
    <div v-if="loadError" class="rounded-xl border border-panel-line bg-panel p-6"><p>Your wardrobe could not load.</p><UButton class="mt-4" label="Try again" @click="reload" /></div>
    <template v-else>
      <div class="wardrobe-workspace">
        <div class="wardrobe-stage">
          <ClientOnly><DecorationsPreview :cosmetics="worn" :skin-url="skinUrl" :player-name="wardrobe?.mcUsername || DEFAULT_DECORATION_PLAYER.name" :cape-url="capeUrl" :model="skinModel" :spin="spin" :animation="animation" :distance="49" :presentation="presentation" fit /></ClientOnly>
          <div class="wardrobe-controls">
            <button type="button" :aria-pressed="spin" @click="spin = !spin"><UIcon name="i-pixelarticons-reload" /><span>Rotate</span></button>
            <button type="button" :aria-pressed="animation === 'walk'" @click="animation = animation === 'walk' ? 'none' : 'walk'"><UIcon name="i-pixelarticons-play" /><span>Walk</span></button>
          </div>
        </div>
        <aside class="wardrobe-inspector" aria-labelledby="outfit-title">
          <h2 id="outfit-title">Your outfit</h2>
          <p class="inspector-intro">Choose a decoration for each part of your character, then make it yours.</p>
          <ul class="outfit-slots">
            <li v-for="slot in DECORATION_SLOTS" :key="slot">
              <span class="slot-label">{{ slotLabel(slot) }}</span>
              <template v-for="item in selected.filter(entry => entry.slot === slot)" :key="item.id">
                <div class="slot-item">
                  <button type="button" class="slot-name" :title="`Show ${item.title}`" @click="present(item)">{{ item.title }}</button>
                  <span class="slot-actions">
                    <button v-if="forSale(item) && checkout.available && !checkout.needsPremium.value" type="button" class="slot-buy" :disabled="!!checkout.busy.value" @click="checkout.buy('item', item.id)">Buy {{ decorationPrice(item) }}</button>
                    <button v-if="isConfigurable(item)" type="button" :aria-expanded="editing === item.id" :aria-controls="`options-${item.id}`" @click="editing = editing === item.id ? null : item.id"><UIcon name="i-pixelarticons-sliders" aria-hidden="true" /><span class="sr-only">Customize {{ item.title }}</span></button>
                    <button type="button" :aria-label="`Remove ${item.title}`" @click="remove(slot)"><UIcon name="i-pixelarticons-close" aria-hidden="true" /></button>
                  </span>
                </div>
                <div v-if="editing === item.id" :id="`options-${item.id}`" class="slot-options">
                  <DecorationsConfigurator :item="item" :model-value="settings[item.id]" @update:model-value="setOptions(item.id, $event)" />
                </div>
              </template>
              <span v-if="!selected.some(entry => entry.slot === slot)" class="slot-empty">None</span>
            </li>
          </ul>
          <p v-if="locked.length" class="locked-note">{{ checkout.available && checkout.needsPremium.value ? `${locked.map(item => item.title).join(' and ')} can be tried on. Buying needs a premium Minecraft account: sign in to Spectra Launcher with your Microsoft account to link it.` : checkout.available ? `Buy ${locked.map(item => item.title).join(' and ')} to save this outfit, or take ${locked.length === 1 ? 'it' : 'them'} off.` : `${locked.map(item => item.title).join(' and ')} can be tried on, but not saved yet.` }}</p>
          <p v-if="checkout.problem.value" class="mt-2 text-sm text-red-300" role="alert">{{ checkout.problem.value }}</p>
          <button type="button" class="spectra-action save-outfit" :disabled="saving || !changed || locked.length > 0" @click="save">{{ saving ? 'Saving…' : 'Save outfit' }}</button>
          <button v-if="changed" type="button" class="reset-outfit" @click="discard">Discard changes</button>
          <p v-if="message" role="status" :class="failure ? 'text-red-300' : 'text-emerald-300'" class="mt-4 text-sm leading-relaxed">{{ message }}</p>
          <button v-if="failure" type="button" class="mt-3 text-sm text-primary underline" @click="reload">Reload saved outfit</button>
          <p v-if="selected.some(item => !item.builtinId)" class="sync-note">These custom decorations can be saved and previewed on the website. They are not available in the launcher yet.</p>
          <p v-else-if="customized" class="sync-note">Colors, styles and positions are saved to your Spectra account. When you wear the same decoration in Spectra Launcher, signed in to this account, the game draws it this way for you and for other players with Spectra Cosmetics 0.6.1.</p>
          <NuxtLink v-if="wardrobe?.canPublish" :to="localePath('/dashboard/publish-decoration')" class="creator-link"><UIcon name="i-pixelarticons-upload" />Publish a decoration</NuxtLink>
        </aside>
      </div>
      <section class="wardrobe-selection" aria-label="Choose decorations">
        <div class="wardrobe-filters"><button type="button" :aria-pressed="activeSlot === 'all'" @click="activeSlot = 'all'">All</button><button v-for="entry in DECORATION_CATEGORIES.filter(entry => entry.id !== 'all')" :key="entry.id" type="button" :aria-pressed="activeSlot === entry.id" @click="activeSlot = entry.id">{{ entry.label }}</button></div>
        <div v-if="catalogError" class="shelf-empty" role="alert">Decorations could not load. <button type="button" class="text-primary underline" :disabled="catalogStatus === 'pending'" @click="refreshCatalog()">Try again</button></div>
        <p v-else-if="!visible.length" class="shelf-empty">No decorations here yet. <NuxtLink :to="localePath('/decorations')" class="text-primary underline">Explore the catalog</NuxtLink></p>
        <div v-else class="wardrobe-shelf"><button v-for="item in visible" :key="item.id" type="button" :aria-pressed="wear.includes(item.id)" @click="equip(item)"><span class="shelf-preview"><DecorationsRender :item="item" :size="256" /></span><span>{{ item.title }}</span><span class="shelf-status">{{ wear.includes(item.id) ? 'Equipped' : forSale(item) ? `Try on · ${decorationPrice(item)}` : 'Try on' }}</span></button></div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.wardrobe-workspace { display: grid; grid-template-columns: minmax(0, 1fr) 280px; align-items: start; border: 1px solid var(--color-panel-line); border-radius: 12px; background: var(--color-panel); }
.wardrobe-stage { position: sticky; top: 88px; min-width: 0; overflow: hidden; height: min(640px, calc(100vh - 112px)); min-height: 440px; }
.wardrobe-stage > :first-child { position: absolute; inset: 0; }
.wardrobe-controls { display: flex; justify-content: center; gap: 8px; position: absolute; bottom: 20px; inset-inline: 16px; }
.wardrobe-controls button { display: inline-flex; align-items: center; gap: 8px; padding: 10px 12px; background: var(--color-raised); border: 1px solid var(--color-raised-line); border-radius: 7px; cursor: pointer; font-size: 12px; }
.wardrobe-controls button[aria-pressed=true] { background: #17333b; border-color: #258096; color: #54d6ee; }
.wardrobe-inspector { align-self: stretch; padding: 20px; background: var(--color-raised); border-left: 1px solid var(--color-panel-line); border-radius: 0 11px 11px 0; }
.wardrobe-inspector h2 { font-size: 18px; font-weight: 600; letter-spacing: -.02em; }
.inspector-intro { color: var(--ui-text-muted); line-height: 1.7; font-size: 13px; margin: 8px 0 16px; }
.outfit-slots { display: grid; gap: 4px; margin-bottom: 18px; }
.outfit-slots > li { padding: 8px 0 10px; border-bottom: 1px solid var(--color-panel-line); }
.slot-label { display: block; color: var(--ui-text-muted); font-size: 12px; }
.slot-empty { display: block; margin-top: 5px; font-size: 14px; color: var(--ui-text-dimmed); }
.slot-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 4px; }
.slot-name { font-size: 14px; text-align: left; cursor: pointer; }
.slot-name:hover { color: #5ed9f1; }
.slot-actions { display: flex; gap: 4px; }
.slot-actions button { display: flex; padding: 6px; border: 1px solid transparent; border-radius: 6px; color: var(--ui-text-muted); cursor: pointer; }
.slot-actions button:hover { background: var(--color-raised); color: var(--ui-text-highlighted); }
.slot-actions button[aria-expanded=true] { border-color: #26859b; background: #17333b; color: #5ed9f1; }
.slot-options { margin-top: 12px; padding: 14px; border: 1px solid var(--color-panel-line); border-radius: 10px; background: var(--color-panel); }
.slot-buy { padding: 4px 8px !important; border-color: #31899f !important; font-size: 12px; color: #5ed9f1 !important; white-space: nowrap; }
.locked-note { margin-top: 4px; color: #e7c77d; font-size: 12px; line-height: 1.6; }
.save-outfit { width: 100%; background: #1d6375; border-color: #31899f; margin-top: 7px; }
.reset-outfit { display: block; margin: 16px auto 0; font-size: 12px; color: var(--ui-text-muted); cursor: pointer; }
.sync-note { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--color-panel-line); color: var(--ui-text-muted); font-size: 12px; line-height: 1.7; }
.creator-link { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #4cd2ec; margin-top: 22px; }
.wardrobe-selection { margin-top: 26px; }
.wardrobe-filters { display: flex; gap: 8px; overflow-x: auto; margin-bottom: 18px; padding-bottom: 2px; }
.wardrobe-filters button { white-space: nowrap; padding: 9px 13px; border: 1px solid var(--color-panel-line); border-radius: 7px; font-size: 13px; color: var(--ui-text-muted); cursor: pointer; }
.wardrobe-filters button[aria-pressed=true] { background: #17333b; border-color: #276173; color: #4cd2ec; }
.shelf-empty { padding: 28px; border: 1px solid var(--color-panel-line); border-radius: 10px; background: var(--color-panel); color: var(--ui-text-muted); font-size: 13px; text-align: center; }
.wardrobe-shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(144px, 1fr)); gap: 12px; }
.wardrobe-shelf > button { display: flex; flex-direction: column; min-width: 0; padding: 0 12px 14px; background: var(--color-panel); border: 1px solid var(--color-panel-line); border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 600; transition: border-color .16s ease, background .16s ease; }
.wardrobe-shelf > button:hover { border-color: var(--ui-border-accented); }
.wardrobe-shelf > button[aria-pressed=true] { border-color: #26badb; background: #1a2e36; }
.shelf-preview { display: block; width: 100%; height: 140px; pointer-events: none; }
.shelf-status { margin-top: 7px; font-size: 11px; font-weight: 400; color: var(--ui-text-muted); }
button:focus-visible { outline: 2px solid #25c8ec; outline-offset: 3px; }
@media (max-width: 1100px) { .wardrobe-workspace { grid-template-columns: minmax(0, 1fr) 280px; } }
@media (max-width: 800px) { .wardrobe-workspace { grid-template-columns: minmax(0, 1fr); }.wardrobe-inspector { border-left: 0; border-top: 1px solid var(--color-panel-line); border-radius: 0 0 11px 11px; }.wardrobe-stage { position: relative; top: 0; height: 420px; min-height: 0; }.wardrobe-shelf { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 420px) { .wardrobe-stage { height: 380px; }.wardrobe-inspector { padding: 18px 16px; }.shelf-preview { height: 150px; } }
</style>
