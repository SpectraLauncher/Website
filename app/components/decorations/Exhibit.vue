<script setup lang="ts">
import { decorationPrice, type Decoration } from '~~/shared/utils/decorations'
import DecorationsRender from './Render.vue'

defineProps<{ item: Decoration, featured?: boolean }>()
const localePath = useLocalePath()
</script>

<template>
  <article class="decoration-exhibit" :class="{ 'exhibit-featured': featured }">
    <div class="exhibit-models">
        <DecorationsRender :item="item" :size="featured ? 768 : 512" />
        <DecorationsRender v-if="featured" :item="item" alternate :size="768" class="exhibit-second-view" />
    </div>
    <div class="exhibit-description">
      <h2><NuxtLink :prefetch="false" :to="localePath(`/decorations/${item.slug}`)">{{ item.title }}</NuxtLink></h2>
      <p class="exhibit-price">{{ decorationPrice(item) }}</p>
      <NuxtLink :prefetch="false" :to="localePath(`/dashboard/decorations?try=${item.slug}`)" class="spectra-action">Try on <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></NuxtLink>
    </div>
  </article>
</template>

<style scoped>
.decoration-exhibit { display: grid; grid-template-columns: minmax(0, 1fr) 36%; align-items: stretch; min-width: 0; min-height: 0; overflow: hidden; background: #202328; border: 1px solid #2c3037; border-radius: 12px; }
.exhibit-models { display: flex; min-width: 0; min-height: 0; height: 100%; overflow: hidden; }
.exhibit-models > * { flex: 1; min-width: 0; }
.exhibit-description { display: flex; flex-direction: column; justify-content: center; align-items: flex-start; padding: 18px 22px 18px 0; }
h2 { color: #f4f5f7; font-size: clamp(20px, 1.88vw, 28px); font-weight: 600; line-height: 1.15; letter-spacing: -.025em; }
h2 a:hover { color: #42d4f1; }
.exhibit-price { margin: 15px 0 24px; color: #d3d8df; font-size: 19px; }
.exhibit-description .spectra-action { width: 100%; }
.exhibit-featured { grid-template-columns: minmax(0, 1fr) 30%; }
.exhibit-featured h2 { font-size: clamp(28px, 2.56vw, 38px); max-width: 190px; text-wrap: balance; }
.exhibit-featured .exhibit-price { font-size: 24px; margin: 26px 0 35px; }
.exhibit-loading { display: grid; place-items: center; color: #b6bdc7; font-size: 13px; }
@media (max-width: 1100px) { .exhibit-second-view { display: none; } .exhibit-featured { grid-template-columns: minmax(0, 1fr) 42%; } .exhibit-description { padding-right: 16px; } }
@media (max-width: 640px) { .decoration-exhibit, .exhibit-featured { grid-template-columns: minmax(0, 1fr) 43%; } h2, .exhibit-featured h2 { font-size: 24px; } .exhibit-price, .exhibit-featured .exhibit-price { margin: 14px 0 20px; font-size: 18px; } }
</style>
