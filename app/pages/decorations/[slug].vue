<script setup lang="ts">
import { decorationPrice, decorationRenderUrl, decorationWearable, DECORATION_CATEGORIES, DECORATION_TAGS, type Decoration } from '~~/shared/utils/decorations'
import { isConfigurable, type DecorationSettings } from '~~/shared/utils/decoration-options'
import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'
import { COLLECTION_TINT, DECORATION_TAG_TONE, decorationCollections, relatedDecorations } from '../../utils/decoration-collections'
definePageMeta({ middleware: 'decorations' })
const route = useRoute()
const localePath = useLocalePath()
const { data, refresh } = await useFetch('/api/catalog/decorations')
const checkout = usePaddleCheckout(refresh)
const items = computed(() => data.value?.items ?? [])
const item = computed(() => items.value.find(item => item.slug === route.params.slug))
if (!item.value) throw createError({ statusCode: 404 })
const { t } = useI18n()
useSeoMeta({ title: () => item.value?.title, description: () => item.value?.summary })
defineOgImage('Entity', { title: () => item.value?.title, description: () => item.value?.summary, kind: () => t('og.decoration'), image: () => item.value ? decorationRenderUrl(item.value) || undefined : undefined, portrait: true })
useSchemaOrg(computed(() => item.value ? [defineProduct({
  name: item.value.title,
  description: item.value.summary,
  image: decorationRenderUrl(item.value) || undefined,
  offers: { price: (item.value.priceMinor / 100).toFixed(2), priceCurrency: 'EUR', availability: 'https://schema.org/InStock' },
})] : []))
const spin = ref(false)
const settings = ref<DecorationSettings>({})
const catalogPlayer = computed(() => item.value?.previewPlayer ?? DEFAULT_DECORATION_PLAYER)
const previewPlayer = ref({ ...catalogPlayer.value })
const presentation = ref({ id: item.value.id, key: 1 })
const cosmetics = computed(() => item.value ? [{ ...item.value, settings: settings.value }] : [])
const configurable = computed(() => item.value ? isConfigurable(item.value) : false)
const owned = computed(() => Boolean(item.value?.priceMinor && decorationWearable(item.value, data.value?.owned ?? [])))
const price = computed(() => owned.value ? 'Owned' : item.value ? decorationPrice(item.value) : '')
const priceTone = computed(() => owned.value ? 'accent' : item.value?.priceMinor ? 'neutral' : 'free')
const slotLabel = (entry: Decoration) => DECORATION_CATEGORIES.find(category => category.id === entry.slot)?.label ?? ''
const tags = computed(() => DECORATION_TAGS.filter(entry => item.value?.tags?.includes(entry.id)))
const related = computed(() => item.value ? relatedDecorations(item.value, items.value) : { sameSlot: [], more: [] })
const sets = computed(() => decorationCollections(items.value, data.value?.bundles ?? []).filter(entry => entry.items.some(member => member.id === item.value?.id)))
const tryOn = computed(() => ({ path: localePath('/dashboard/decorations'), query: { try: item.value?.slug, ...(Object.keys(settings.value).length ? { options: JSON.stringify(settings.value) } : {}) } }))
const itemPath = (entry: Decoration) => localePath(`/decorations/${entry.slug}`)
const setPath = (slug: string) => localePath(`/decorations/sets/${slug}`)
const slotPath = computed(() => ({ path: localePath('/decorations'), query: { category: item.value?.slot } }))
const subtitle = (entry: Decoration) => `${slotLabel(entry)} · ${decorationPrice(entry)}`
const entryTags = (entry: Decoration) => DECORATION_TAGS.filter(tag => entry.tags?.includes(tag.id))
watch(() => item.value?.id, (id) => {
  if (!id) return
  settings.value = {}
  previewPlayer.value = { ...catalogPlayer.value }
  presentation.value = { id, key: presentation.value.key + 1 }
})
function replay() { if (item.value) presentation.value = { id: item.value.id, key: presentation.value.key + 1 } }
</script>

<template>
  <AeroPage v-if="item">
    <AeroShowroom :tint="item.channels?.[0]?.default">
      <template #stage>
        <ClientOnly><DecorationsPreview class="preview" :cosmetics="cosmetics" :skin-url="previewPlayer.skin" :player-name="previewPlayer.name" :cape-url="previewPlayer.cape" :model="previewPlayer.model" :spin="spin" :animation="item.slot === 'pet' ? 'walk' : 'none'" :distance="48" :presentation="presentation" fit /></ClientOnly>
      </template>
      <template #caption>
        <span class="hint">Drag to turn</span>
        <AeroButton variant="ghost" size="sm" icon="i-pixelarticons-reload" :pressed="spin" @click="spin = !spin">Auto rotate</AeroButton>
        <AeroButton variant="ghost" size="sm" icon="i-pixelarticons-play" @click="replay">Replay</AeroButton>
      </template>

      <nav class="crumbs" aria-label="Breadcrumb">
        <NuxtLink :to="localePath('/decorations')">Decorations</NuxtLink>
        <UIcon name="i-pixelarticons-chevron-right" aria-hidden="true" />
        <NuxtLink :to="slotPath">{{ slotLabel(item) }}</NuxtLink>
      </nav>
      <div class="title-row">
        <h1 class="aero-headline">{{ item.title }}</h1>
        <AeroChip :tone="priceTone">{{ price }}</AeroChip>
      </div>
      <p class="aero-muted summary">{{ item.summary }}</p>
      <div v-if="tags.length" class="tags">
        <AeroChip v-for="entry in tags" :key="entry.id" :tone="DECORATION_TAG_TONE[entry.id]" size="sm">{{ entry.label }}</AeroChip>
      </div>
      <p v-for="entry in sets" :key="entry.bundle.id" class="set-note">
        <UIcon name="i-pixelarticons-card-stack" aria-hidden="true" />
        <span>Part of the <NuxtLink :to="setPath(entry.bundle.slug)">{{ entry.bundle.title }}</NuxtLink> set</span>
      </p>
      <div class="actions">
        <AeroButton v-if="item.priceMinor && !owned && checkout.available && !checkout.needsPremium.value" variant="primary" size="lg" block :disabled="!!checkout.busy.value" @click="checkout.buy('item', item.id)">{{ checkout.busy.value ? 'Opening checkout…' : `Buy for ${decorationPrice(item)}` }}</AeroButton>
        <AeroButton :to="tryOn" :variant="item.priceMinor && !owned && checkout.available && !checkout.needsPremium.value ? 'ghost' : 'primary'" size="lg" block icon="i-pixelarticons-human">Try on in your wardrobe</AeroButton>
      </div>
      <DecorationsPromoField v-if="item.priceMinor && !owned && checkout.available && !checkout.needsPremium.value" v-model="checkout.promo.value" />
      <p v-if="checkout.problem.value" class="note error" role="alert">{{ checkout.problem.value }}</p>
      <p v-else-if="item.priceMinor && !owned && checkout.available && checkout.needsPremium.value" class="note">Buying needs a premium Minecraft account. Sign in to Spectra Launcher with your Microsoft account and it is linked to this account.</p>
      <p v-else-if="item.priceMinor && !owned" class="note">{{ checkout.available ? 'Paid once, yours on your Spectra account. Paddle handles the payment as our reseller.' : 'This decoration will be for sale soon.' }}</p>
      <p class="note">Works in game on a premium (bought) Minecraft account. On an offline account only you see your decorations, and you don’t see other players’.</p>
      <DecorationsPlayerPicker v-model="previewPlayer" :default-player="catalogPlayer" label="Try your Minecraft skin" class="block-sep" />
      <section v-if="configurable" class="block-sep" aria-labelledby="options-title">
        <h2 id="options-title" class="aero-label options-title">Make it yours</h2>
        <DecorationsConfigurator v-model="settings" :item="item" />
        <p class="note">{{ item.builtinId ? 'These options change this preview and carry over when you try it on. Save them in your wardrobe to wear them in game through Spectra Launcher.' : 'These options change this preview and carry over to your website wardrobe. This decoration is not available in the launcher yet.' }}</p>
      </section>
    </AeroShowroom>

    <main class="aero-wrap rails">
      <AeroRail v-if="related.sameSlot.length" :title="`More ${slotLabel(item).toLowerCase()}`">
        <template #more><AeroButton variant="ghost" size="sm" :to="slotPath">See all</AeroButton></template>
        <AeroDecoCard v-for="entry in related.sameSlot" :key="entry.id" :to="itemPath(entry)" :title="entry.title" :subtitle="subtitle(entry)" :tint="entry.channels?.[0]?.default">
          <template #image><DecorationsRender :item="entry" :size="512" /></template>
          <template v-if="entryTags(entry).length" #badge><AeroChip v-for="tag in entryTags(entry)" :key="tag.id" :tone="DECORATION_TAG_TONE[tag.id]" size="sm">{{ tag.label }}</AeroChip></template>
        </AeroDecoCard>
      </AeroRail>
      <AeroRail v-if="sets.length" :title="sets.length === 1 ? 'The set it comes from' : 'Sets with this decoration'" lede="Decorations made to be worn together." :columns="3">
        <AeroSetCard v-for="entry in sets" :key="entry.bundle.id" :to="setPath(entry.bundle.slug)" :title="entry.bundle.title" :items="entry.items.map(member => member.title)" :tint="COLLECTION_TINT[entry.tone]" badge="Set">
          <template #image><DecorationsRender :bundle="entry.bundle" :size="512" decorative /></template>
        </AeroSetCard>
      </AeroRail>
      <AeroRail v-if="related.more.length" title="You might also like">
        <AeroDecoCard v-for="entry in related.more" :key="entry.id" :to="itemPath(entry)" :title="entry.title" :subtitle="subtitle(entry)" :tint="entry.channels?.[0]?.default">
          <template #image><DecorationsRender :item="entry" :size="512" /></template>
          <template v-if="entryTags(entry).length" #badge><AeroChip v-for="tag in entryTags(entry)" :key="tag.id" :tone="DECORATION_TAG_TONE[tag.id]" size="sm">{{ tag.label }}</AeroChip></template>
        </AeroDecoCard>
      </AeroRail>
    </main>
  </AeroPage>
</template>

<style scoped>
.preview { width: 100%; height: 100%; }
.hint { padding: 0 6px; }
.crumbs { display: flex; align-items: center; gap: 6px; color: var(--aero-muted); font-size: .88rem; }
.crumbs a { color: inherit; text-decoration: none; }
.crumbs a:hover { color: var(--aero-text); }
.title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.summary { max-width: 42ch; line-height: 1.65; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; }
.set-note { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border: 1px solid rgb(155 132 255 / 28%); border-radius: 12px; background: rgb(155 132 255 / 8%); color: var(--aero-soft); font-size: .92rem; }
.set-note a { color: #c9bcff; font-weight: 650; }
.actions { display: grid; gap: 10px; }
.note { max-width: 46ch; color: var(--aero-muted); font-size: .85rem; line-height: 1.6; }
.note.error { color: #fca5a5; }
.block-sep { padding-top: 18px; border-top: 1px solid var(--aero-line); }
.options-title { margin-bottom: 14px; }
.block-sep .note { margin-top: 16px; }
.rails { display: grid; gap: 56px; padding-top: 24px; padding-bottom: 96px; }
</style>
