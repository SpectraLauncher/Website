<script setup lang="ts">
import { bundleRenderUrl, decorationPrice, decorationWearable, DECORATION_CATEGORIES, type Decoration } from '~~/shared/utils/decorations'
import { DEFAULT_DECORATION_PLAYER } from '~~/shared/utils/decoration-player'
import { COLLECTION_TINT, decorationCollections } from '../../../utils/decoration-collections'
definePageMeta({ middleware: 'decorations' })
const route = useRoute()
const localePath = useLocalePath()
const { data, refresh } = await useFetch('/api/catalog/decorations')
const checkout = usePaddleCheckout(refresh)
const collections = computed(() => decorationCollections(data.value?.items ?? [], data.value?.bundles ?? []))
const set = computed(() => collections.value.find(entry => entry.bundle.slug === route.params.slug))
if (!set.value) throw createError({ statusCode: 404 })
const { t } = useI18n()
useSeoMeta({ title: () => set.value?.bundle.title, description: () => set.value?.bundle.summary })
defineOgImage('Entity', { title: () => set.value?.bundle.title, description: () => set.value?.bundle.summary, kind: () => t('og.set'), image: () => set.value ? bundleRenderUrl(set.value.bundle) : undefined, portrait: true })
const spin = ref(false)
const presentation = ref({ id: set.value.bundle.id, key: 1 })
const owned = (item: Decoration) => Boolean(item.priceMinor && decorationWearable(item, data.value?.owned ?? []))
const priceMinor = computed(() => set.value?.bundle.priceMinor ?? 0)
const onSale = computed(() => Boolean(priceMinor.value && checkout.available && set.value?.items.some(item => !owned(item))))
const forSale = computed(() => onSale.value && !checkout.needsPremium.value)
const price = computed(() => decorationPrice({ priceMinor: priceMinor.value, currency: 'EUR' }))
const others = computed(() => collections.value.filter(entry => entry.bundle.id !== set.value?.bundle.id))
const slotLabel = (item: Decoration) => DECORATION_CATEGORIES.find(category => category.id === item.slot)?.label ?? ''
const setPath = (slug: string) => localePath(`/decorations/sets/${slug}`)
watch(() => set.value?.bundle.id, id => { if (id) presentation.value = { id, key: presentation.value.key + 1 } })
function replay() { if (set.value) presentation.value = { id: set.value.bundle.id, key: presentation.value.key + 1 } }
</script>

<template>
  <AeroPage v-if="set">
    <AeroShowroom :tint="COLLECTION_TINT[set.tone]">
      <template #stage>
        <ClientOnly><DecorationsPreview class="preview" :cosmetics="set.items" :skin-url="DEFAULT_DECORATION_PLAYER.skin" :player-name="DEFAULT_DECORATION_PLAYER.name" :model="DEFAULT_DECORATION_PLAYER.model" :spin="spin" :distance="52" :presentation="presentation" fit /></ClientOnly>
      </template>
      <template #caption>
        <span class="hint">Drag to turn</span>
        <AeroButton variant="ghost" size="sm" icon="i-pixelarticons-reload" :pressed="spin" @click="spin = !spin">Auto rotate</AeroButton>
        <AeroButton variant="ghost" size="sm" icon="i-pixelarticons-play" @click="replay">Replay</AeroButton>
      </template>

      <nav class="crumbs" aria-label="Breadcrumb">
        <NuxtLink :to="localePath('/decorations')">Decorations</NuxtLink>
        <UIcon name="i-pixelarticons-chevron-right" aria-hidden="true" />
        <NuxtLink :to="{ path: localePath('/decorations'), query: { category: 'sets' } }">Sets</NuxtLink>
      </nav>
      <div class="title-row">
        <h1 class="aero-headline">{{ set.bundle.title }}</h1>
        <AeroChip tone="violet">Set</AeroChip>
        <AeroChip :tone="priceMinor ? 'neutral' : 'free'">{{ price }}</AeroChip>
      </div>
      <p v-if="set.bundle.summary" class="aero-muted summary">{{ set.bundle.summary }}</p>
      <div>
        <p class="aero-label">{{ set.items.length }} {{ set.items.length === 1 ? 'decoration' : 'decorations' }} in this set</p>
        <ul class="included">
          <li v-for="item in set.items" :key="item.id">
            <NuxtLink :to="localePath(`/decorations/${item.slug}`)" :prefetch="false">
              <span class="thumb"><DecorationsRender :item="item" :size="256" decorative /></span>
              <span class="name"><b>{{ item.title }}</b><span>{{ slotLabel(item) }}</span></span>
              <span v-if="owned(item)" class="owned"><UIcon name="i-pixelarticons-check" aria-hidden="true" />Owned</span>
              <UIcon v-else name="i-pixelarticons-chevron-right" class="go" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ul>
      </div>
      <div class="actions">
        <AeroButton v-if="forSale" variant="violet" size="lg" block :disabled="!!checkout.busy.value" @click="checkout.buy('bundle', set.bundle.id)">{{ checkout.busy.value ? 'Opening checkout…' : `Buy the set for ${price}` }}</AeroButton>
        <AeroButton :to="localePath('/dashboard/decorations')" :variant="forSale ? 'ghost' : 'primary'" size="lg" block icon="i-pixelarticons-human">Open your wardrobe</AeroButton>
      </div>
      <DecorationsPromoField v-if="forSale" v-model="checkout.promo.value" />
      <p v-if="checkout.problem.value" class="note error" role="alert">{{ checkout.problem.value }}</p>
      <p v-else-if="onSale && checkout.needsPremium.value" class="note">Buying needs a premium Minecraft account. Sign in to Spectra Launcher with your Microsoft account and it is linked to this account.</p>
      <p v-else-if="forSale" class="note">Paid once, every decoration in the set is yours on your Spectra account. Paddle handles the payment as our reseller.</p>
      <p class="note">Works in game on a premium (bought) Minecraft account. On an offline account only you see your decorations, and you don’t see other players’.</p>
    </AeroShowroom>

    <main class="aero-wrap rails">
      <AeroRail v-if="others.length" title="Other sets" :columns="3">
        <template #more><AeroButton variant="ghost" size="sm" :to="{ path: localePath('/decorations'), query: { category: 'sets' } }">All sets</AeroButton></template>
        <AeroSetCard v-for="entry in others" :key="entry.bundle.id" :to="setPath(entry.bundle.slug)" :title="entry.bundle.title" :items="entry.items.map(item => item.title)" :tint="COLLECTION_TINT[entry.tone]" badge="Set">
          <template #image><DecorationsRender :bundle="entry.bundle" :size="512" decorative /></template>
        </AeroSetCard>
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
.title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.title-row h1 { margin-right: 4px; }
.summary { max-width: 42ch; line-height: 1.65; }
.included { display: grid; gap: 8px; margin: 10px 0 0; padding: 0; list-style: none; }
.included a { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 6px 14px 6px 6px; border: 1px solid var(--aero-line); border-radius: 12px; background: var(--aero-well); color: inherit; text-decoration: none; transition: border-color .2s; }
.included a:hover { border-color: var(--aero-line-strong); }
.thumb { display: grid; place-items: center; width: 56px; height: 56px; overflow: hidden; border-radius: 9px; background: #1c1f27; }
.name { display: grid; gap: 2px; min-width: 0; }
.name b { font-weight: 650; }
.name span { color: var(--aero-muted); font-size: .88rem; }
.owned { display: inline-flex; align-items: center; gap: 6px; color: #8ff0bd; font-size: .85rem; font-weight: 600; }
.go { width: 18px; height: 18px; color: var(--aero-muted); }
.actions { display: grid; gap: 10px; }
.note { max-width: 46ch; color: var(--aero-muted); font-size: .85rem; line-height: 1.6; }
.note.error { color: #fca5a5; }
.rails { padding-top: 24px; padding-bottom: 96px; }
</style>
