<script setup lang="ts">
import DecorationsRender from './Render.vue'
import type { DecorationCollection } from '../../utils/decoration-collections'

defineProps<{ collection: DecorationCollection, banner?: boolean }>()
const localePath = useLocalePath()
</script>

<template>
  <NuxtLink :to="{ path: localePath('/decorations'), query: { bundle: collection.bundle.slug } }" :prefetch="false" :aria-current-value="false" class="collection-card" :class="{ 'collection-banner': banner }" :data-tone="collection.tone" :data-collection="collection.bundle.slug">
    <div class="collection-scene" aria-hidden="true" />
    <div class="collection-art" aria-hidden="true">
      <DecorationsRender v-if="collection.artwork[1]" :item="collection.artwork[1]" :size="512" decorative class="collection-support" />
      <DecorationsRender v-if="collection.artwork[0]" :item="collection.artwork[0]" :size="512" decorative class="collection-lead" />
    </div>
    <div class="collection-copy">
      <h2>{{ collection.bundle.title }}</h2>
      <p v-if="collection.bundle.summary" class="collection-summary">{{ collection.bundle.summary }}</p>
      <div class="collection-footer">
        <span class="collection-count">{{ collection.items.length }} {{ collection.items.length === 1 ? 'decoration' : 'decorations' }}<template v-if="collection.bundle.priceMinor"> · ${{ (collection.bundle.priceMinor / 100).toFixed(2) }}</template><template v-else-if="collection.items.every(item => item.priceMinor === 0)"> · Free</template></span>
        <span class="collection-browse">Explore collection <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></span>
      </div>
    </div>
  </NuxtLink>
</template>

<style scoped>
.collection-card { --collection-accent: var(--catalog-cyan); --collection-ink: #143747; --collection-edge: #376876; --collection-secondary: #d3ecf0; --collection-image: url('/catalog-scenes/ice-cavern.webp'); position: relative; display: block; min-width: 0; overflow: hidden; isolation: isolate; min-height: 238px; padding: 22px; border: 1px solid var(--collection-edge); border-radius: 12px; background: var(--collection-ink); color: #fffaf3; text-decoration: none; scroll-snap-align: start; transition: border-color .16s ease; }
.collection-card[data-tone=green] { --collection-accent: var(--catalog-green); --collection-ink: #153d30; --collection-edge: #416650; --collection-secondary: #d1e6d7; --collection-image: url('/catalog-scenes/redwood-canopy.webp'); }
.collection-card[data-tone=violet] { --collection-accent: var(--catalog-violet); --collection-ink: #302043; --collection-edge: #66507f; --collection-secondary: #e2d5ee; --collection-image: url('/catalog-scenes/moss-cavern.webp'); }
.collection-card[data-tone=amber] { --collection-accent: var(--catalog-amber); --collection-ink: #41301c; --collection-edge: #7a6343; --collection-secondary: #eee0c8; --collection-image: url('/catalog-scenes/redwood-trail.webp'); }
.collection-card[data-tone=rose] { --collection-accent: var(--catalog-rose); --collection-ink: #422533; --collection-edge: #7a4e60; --collection-secondary: #efdae3; --collection-image: url('/bg.webp'); }
.collection-card[data-collection=stardust] { --collection-image: url('/bg.webp'); }
.collection-scene { position: absolute; z-index: -2; inset: 0; background-image: linear-gradient(90deg, var(--collection-ink) 8%, color-mix(in srgb, var(--collection-ink) 94%, transparent) 64%, color-mix(in srgb, var(--collection-ink) 25%, transparent)), var(--collection-image); background-position: center, center 62%; background-size: cover; }
.collection-art { position: absolute; z-index: -1; inset: 0; pointer-events: none; }
.collection-art :deep(.collection-lead) { position: absolute; right: -44px; bottom: -14px; width: 244px; height: 258px; }
.collection-art :deep(.collection-support) { position: absolute; right: 40px; bottom: -16px; width: 176px; height: 198px; }
.collection-copy { display: flex; flex-direction: column; align-items: flex-start; min-height: 192px; max-width: 59%; }
h2 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; max-width: 100%; color: #fffaf3; font-size: 26px; font-weight: 600; line-height: 1.12; letter-spacing: -.03em; overflow-wrap: anywhere; text-wrap: balance; }
.collection-summary { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; margin-top: 10px; max-width: 25ch; color: var(--collection-secondary); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.collection-footer { display: flex; flex-direction: column; align-items: flex-start; gap: 9px; margin-top: auto; padding-top: 18px; }
.collection-count { color: var(--collection-secondary); font-size: 11px; line-height: 1.5; }
.collection-browse { display: inline-flex; align-items: center; gap: 8px; min-height: 24px; color: var(--collection-accent); font-size: 12px; font-weight: 600; line-height: 1.4; }
.collection-browse .iconify { flex-shrink: 0; transition: transform .16s ease; }
.collection-card:hover { border-color: var(--collection-accent); }
.collection-card:hover .collection-browse .iconify { transform: translateX(3px); }
.collection-card:focus-visible { outline: 2px solid #25c8ec; outline-offset: 3px; }
.collection-banner { min-height: 164px; margin-top: 28px; padding: 22px 26px; }
.collection-banner .collection-copy { min-height: 118px; max-width: 56%; }
.collection-banner h2 { font-size: 28px; }
.collection-banner .collection-summary { max-width: 52ch; -webkit-line-clamp: 2; }
.collection-banner .collection-footer { flex-direction: row; align-items: center; flex-wrap: wrap; gap: 8px 20px; padding-top: 12px; }
.collection-banner .collection-art :deep(.collection-lead) { right: 2%; bottom: -34px; width: 320px; height: 244px; }
.collection-banner .collection-art :deep(.collection-support) { right: 21%; bottom: -24px; width: 220px; height: 196px; }
@media (max-width: 1100px) { .collection-copy { max-width: 62%; }.collection-art :deep(.collection-lead) { right: -54px; width: 226px; }.collection-art :deep(.collection-support) { display: none; }.collection-banner .collection-art :deep(.collection-support) { display: block; right: 20%; } }
@media (max-width: 540px) { .collection-card { min-height: 218px; padding: 18px; }.collection-copy { min-height: 180px; max-width: 62%; }h2 { font-size: 24px; }.collection-art :deep(.collection-lead) { right: -60px; bottom: -14px; width: 220px; height: 230px; }.collection-art :deep(.collection-support) { right: 45px; width: 148px; height: 164px; }.collection-summary { font-size: 12px; }.collection-banner { min-height: 190px; }.collection-banner .collection-copy { min-height: 152px; max-width: 65%; }.collection-banner h2 { font-size: 24px; }.collection-banner .collection-summary { -webkit-line-clamp: 3; }.collection-banner .collection-footer { flex-direction: column; align-items: flex-start; gap: 6px; }.collection-banner .collection-art :deep(.collection-lead) { right: -58px; bottom: -10px; width: 210px; height: 220px; }.collection-banner .collection-art :deep(.collection-support) { display: none; } }
@media (prefers-reduced-motion: reduce) { .collection-card, .collection-browse .iconify { transition: none; }.collection-card:hover .collection-browse .iconify { transform: none; } }
</style>
