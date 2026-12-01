<script setup lang="ts">
import { decorationPrice, DECORATION_CATEGORIES } from '~~/shared/utils/decorations'
definePageMeta({ middleware: 'decorations' })
const route = useRoute()
const localePath = useLocalePath()
const { data } = await useFetch('/api/catalog/decorations')
const item = computed(() => data.value?.items.find(item => item.slug === route.params.slug))
if (!item.value) throw createError({ statusCode: 404 })
useSeoMeta({ title: () => `${item.value?.title} · Spectra` })
const spin = ref(false)
const outline = ref(false)
const category = computed(() => DECORATION_CATEGORIES.find(category => category.id === item.value?.slot)?.label)
</script>

<template>
  <UiPageShell v-if="item" width="max-w-[1440px]">
    <NuxtLink :to="localePath('/decorations')" class="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-primary"><UIcon name="i-pixelarticons-arrow-left" /> All decorations</NuxtLink>
    <div class="decoration-detail">
      <div class="detail-stage">
        <ClientOnly><DecorationsPreview :cosmetics="[item]" :yaw="item.slot === 'back' || item.slot === 'tail' ? 155 : -25" :spin="spin" :outline="outline" :distance="48" /></ClientOnly>
        <div class="stage-controls"><button type="button" :aria-pressed="spin" @click="spin = !spin"><UIcon name="i-pixelarticons-reload" />Auto rotate</button><button type="button" :aria-pressed="outline" @click="outline = !outline"><UIcon name="i-pixelarticons-frame" />Outline preview</button></div>
      </div>
      <div class="detail-copy"><h1>{{ item.title }}</h1><p class="detail-category">{{ category }}</p><p class="detail-summary">{{ item.summary }}</p><p class="detail-price">{{ decorationPrice(item) }}</p><NuxtLink :to="localePath(`/dashboard/decorations?try=${item.slug}`)" class="spectra-action primary-action" :prefetch="false">Try on in your wardrobe <UIcon name="i-pixelarticons-arrow-right" /></NuxtLink><p class="detail-note">Drag the character to see every angle. The outline switch changes this preview.</p></div>
    </div>
  </UiPageShell>
</template>

<style scoped>
.decoration-detail { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); gap: 48px; align-items: center; }.detail-stage { height: 620px; position: relative; border: 1px solid #30363f; background: #1d2025; border-radius: 12px; }.detail-copy h1 { font-size: 40px; font-weight: 600; letter-spacing: -.035em; line-height: 1.15; }.detail-category { margin-top: 16px; color: #43d1ed; font-size: 14px; }.detail-summary { margin: 28px 0; color: #b5bdc9; line-height: 1.8; max-width: 40ch; }.detail-price { font-size: 28px; font-weight: 600; margin-bottom: 28px; }.primary-action { background: #1c6577; border-color: #318ba0; }.primary-action:hover { background: #237b90; }.detail-note { max-width: 40ch; font-size: 13px; color: #aeb8c6; margin-top: 22px; line-height: 1.7; }.stage-controls { position: absolute; bottom: 18px; left: 18px; right: 18px; display: flex; justify-content: center; gap: 8px; }.stage-controls button { display: inline-flex; align-items: center; gap: 8px; border: 1px solid #38424d; border-radius: 7px; padding: 10px 12px; font-size: 12px; background: #262d35; cursor: pointer; }.stage-controls button[aria-pressed=true] { border-color: #26859b; color: #5ed9f1; background: #17333b; }@media (max-width: 850px) { .decoration-detail { grid-template-columns: 1fr; gap: 28px; }.detail-stage { height: 480px; }.detail-copy h1 { font-size: 32px; } }@media (max-width: 450px) { .detail-stage { height: 410px; }.stage-controls { left: 8px; right: 8px; } }
</style>
