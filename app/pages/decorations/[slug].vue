<script setup lang="ts">
import { decorationPrice, decorationWearable, DECORATION_CATEGORIES } from '~~/shared/utils/decorations'
import { isConfigurable, type DecorationSettings } from '~~/shared/utils/decoration-options'
import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'
definePageMeta({ middleware: 'decorations' })
const route = useRoute()
const localePath = useLocalePath()
const { data, refresh } = await useFetch('/api/catalog/decorations')
const checkout = usePaddleCheckout(refresh)
const item = computed(() => data.value?.items.find(item => item.slug === route.params.slug))
if (!item.value) throw createError({ statusCode: 404 })
useSeoMeta({ title: () => `${item.value?.title} · Spectra` })
const spin = ref(false)
const settings = ref<DecorationSettings>({})
const catalogPlayer = computed(() => item.value?.previewPlayer ?? DEFAULT_DECORATION_PLAYER)
const previewPlayer = ref({ ...catalogPlayer.value })
const presentation = ref({ id: item.value.id, key: 1 })
const cosmetics = computed(() => item.value ? [{ ...item.value, settings: settings.value }] : [])
const configurable = computed(() => item.value ? isConfigurable(item.value) : false)
const owned = computed(() => Boolean(item.value?.priceMinor && decorationWearable(item.value, data.value?.owned ?? [])))
const category = computed(() => DECORATION_CATEGORIES.find(category => category.id === item.value?.slot)?.label)
const tryOn = computed(() => ({ path: localePath('/dashboard/decorations'), query: { try: item.value?.slug, ...(Object.keys(settings.value).length ? { options: JSON.stringify(settings.value) } : {}) } }))
watch(() => item.value?.id, (id) => {
  if (!id) return
  settings.value = {}
  previewPlayer.value = { ...catalogPlayer.value }
  presentation.value = { id, key: presentation.value.key + 1 }
})
function replay() { if (item.value) presentation.value = { id: item.value.id, key: presentation.value.key + 1 } }
</script>

<template>
  <UiPageShell v-if="item" width="max-w-[1440px]">
    <NuxtLink :to="localePath('/decorations')" class="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-primary"><UIcon name="i-pixelarticons-arrow-left" /> All decorations</NuxtLink>
    <div class="decoration-detail">
      <div class="detail-stage">
        <ClientOnly><DecorationsPreview :cosmetics="cosmetics" :skin-url="previewPlayer.skin" :player-name="previewPlayer.name" :cape-url="previewPlayer.cape" :model="previewPlayer.model" :spin="spin" :animation="item.slot === 'pet' ? 'walk' : 'none'" :distance="48" :presentation="presentation" fit /></ClientOnly>
        <div class="stage-controls"><button type="button" :aria-pressed="spin" @click="spin = !spin"><UIcon name="i-pixelarticons-reload" />Auto rotate</button><button type="button" @click="replay"><UIcon name="i-pixelarticons-play" />Replay</button></div>
      </div>
      <div class="detail-copy">
        <h1>{{ item.title }}</h1>
        <p class="detail-category">{{ category }}</p>
        <p class="detail-summary">{{ item.summary }}</p>
        <p class="detail-price">{{ owned ? 'Owned' : decorationPrice(item) }}</p>
        <div class="detail-actions">
          <button v-if="item.priceMinor && !owned && checkout.available" type="button" class="spectra-action primary-action" :disabled="!!checkout.busy.value" @click="checkout.buy('item', item.id)">{{ checkout.busy.value ? 'Opening checkout…' : `Buy for ${decorationPrice(item)}` }}</button>
          <NuxtLink :to="tryOn" class="spectra-action" :class="{ 'primary-action': !item.priceMinor || owned || !checkout.available }" :prefetch="false">Try on in your wardrobe <UIcon name="i-pixelarticons-arrow-right" /></NuxtLink>
        </div>
        <p v-if="checkout.problem.value" class="detail-note text-red-300" role="alert">{{ checkout.problem.value }}</p>
        <p v-else-if="item.priceMinor && !owned" class="detail-note">{{ checkout.available ? 'Paid once, yours on your Spectra account. Paddle handles the payment as our reseller.' : 'This decoration will be for sale soon.' }}</p>
        <DecorationsPlayerPicker v-model="previewPlayer" :default-player="catalogPlayer" label="Try your Minecraft skin" class="detail-player" />
        <section v-if="configurable" class="detail-options" aria-labelledby="detail-options-title">
          <h2 id="detail-options-title">Make it yours</h2>
          <DecorationsConfigurator v-model="settings" :item="item" />
          <p class="detail-note">{{ item.builtinId ? 'These options change this preview and carry over when you try it on. Save them in your wardrobe to wear them in game through Spectra Launcher.' : 'These options change this preview and carry over to your website wardrobe. This decoration is not available in the launcher yet.' }}</p>
        </section>
        <p v-else class="detail-note">Drag the character to see every angle.</p>
      </div>
    </div>
  </UiPageShell>
</template>

<style scoped>
.decoration-detail { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(300px, 1fr); gap: 28px; align-items: start; }
.detail-stage { position: sticky; top: 88px; min-width: 0; overflow: hidden; height: min(480px, calc(100vh - 120px)); min-height: 380px; padding-bottom: 60px; border: 1px solid #30363f; background: #1d2025; border-radius: 12px; }
.detail-copy { min-width: 0; padding-top: 12px; }
.detail-player { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--color-panel-line); }
.detail-copy h1 { font-size: 28px; font-weight: 600; letter-spacing: -.035em; line-height: 1.15; }
.detail-category { margin-top: 8px; color: #43d1ed; font-size: 14px; }
.detail-summary { margin: 16px 0; color: #b5bdc9; line-height: 1.8; max-width: 40ch; }
.detail-price { font-size: 20px; font-weight: 600; margin-bottom: 18px; }
.detail-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.primary-action { background: #1c6577; border-color: #318ba0; }
.primary-action:hover { background: #237b90; }
.detail-options { margin-top: 24px; padding: 18px; border: 1px solid #30363f; border-radius: 12px; background: #1d2025; }
.detail-options h2 { margin-bottom: 14px; font-size: 16px; font-weight: 600; letter-spacing: -.015em; }
.detail-note { max-width: 46ch; font-size: 13px; color: #aeb8c6; margin-top: 16px; line-height: 1.6; }
.detail-options .detail-note { margin-top: 20px; padding-top: 16px; border-top: 1px solid #30363f; }
.stage-controls { position: absolute; bottom: 18px; left: 18px; right: 18px; display: flex; justify-content: center; gap: 8px; }
.stage-controls button { display: inline-flex; align-items: center; gap: 8px; border: 1px solid #38424d; border-radius: 7px; padding: 10px 12px; font-size: 12px; background: #262d35; cursor: pointer; }
.stage-controls button:hover { background: #2e3741; }
.stage-controls button[aria-pressed=true] { border-color: #26859b; color: #5ed9f1; background: #17333b; }
@media (max-width: 900px) { .decoration-detail { grid-template-columns: minmax(0, 1fr); gap: 24px; }.detail-stage { position: relative; top: 0; height: 380px; min-height: 0; }.detail-copy { padding-top: 0; }.detail-copy h1 { font-size: 26px; } }
@media (max-width: 450px) { .detail-stage { height: 320px; }.stage-controls { left: 8px; right: 8px; }.detail-options { padding: 18px; } }
</style>
