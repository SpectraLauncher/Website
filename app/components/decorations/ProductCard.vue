<script setup lang="ts">
import { decorationPrice, DECORATION_CATEGORIES, DECORATION_TAGS, type Decoration } from '~~/shared/utils/decorations'
import DecorationsRender from './Render.vue'

const props = defineProps<{ item: Decoration }>()
const localePath = useLocalePath()
const category = computed(() => DECORATION_CATEGORIES.find(category => category.id === props.item.slot)?.label)
const tags = computed(() => DECORATION_TAGS.filter(tag => props.item.tags?.includes(tag.id)))
</script>

<template>
  <article class="decoration-product">
    <NuxtLink :prefetch="false" :to="localePath(`/decorations/${item.slug}`)" class="product-image" :aria-label="`View ${item.title}`">
      <DecorationsRender :item="item" :size="512" />
      <ul v-if="tags.length" class="product-tags"><li v-for="tag in tags" :key="tag.id" :class="`tag-${tag.id}`">{{ tag.label }}</li></ul>
    </NuxtLink>
    <div class="product-info">
      <p class="product-category">{{ category }}</p>
      <div class="product-title"><h3><NuxtLink :prefetch="false" :to="localePath(`/decorations/${item.slug}`)">{{ item.title }}</NuxtLink></h3><span>{{ decorationPrice(item) }}</span></div>
      <NuxtLink :prefetch="false" :to="localePath(`/dashboard/decorations?try=${item.slug}`)" class="product-try">Try on <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></NuxtLink>
    </div>
  </article>
</template>

<style scoped>
.decoration-product { min-width: 0; overflow: hidden; background: rgb(32 35 40 / 86%); border: 1px solid #2e343c; border-radius: 12px; transition: border-color .16s ease; }
.decoration-product:hover { border-color: #52717d; }
.product-image { display: block; position: relative; height: 190px; }
.product-placeholder { position: absolute; inset: 0; display: grid; place-items: center; color: #b5bdc9; font-size: 13px; }
.product-tags { position: absolute; top: 8px; left: 8px; display: flex; flex-wrap: wrap; gap: 4px; }
.product-tags li { padding: 2px 6px; border: 1px solid #3c4650; border-radius: 4px; background: rgb(22 24 28 / 88%); color: #d3d8df; font-size: 10px; font-weight: 600; line-height: 1.4; letter-spacing: .02em; text-transform: uppercase; }
.product-tags .tag-new { border-color: #285a68; color: #49d3ee; }
.product-tags .tag-popular { border-color: #6b5426; color: #f0c674; }
.product-tags .tag-seasonal { border-color: #3d5c4d; color: #9fdcb8; }
.product-tags .tag-limited { border-color: #6e3a44; color: #f3a1ad; }
.product-info { padding: 12px; border-top: 1px solid #2e343c; }
.product-category { color: #b5bdc9; font-size: 11px; margin-bottom: 5px; }
.product-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
h3 { font-size: 13px; font-weight: 600; line-height: 1.5; color: #f4f5f7; }.product-title > span { flex-shrink: 0; font-size: 12px; color: #bce7d7; }
.product-try { display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; color: #45d0ed; font-size: 12px; font-weight: 600; }
@media (max-width: 540px) { .product-image { height: 172px; }.product-tags { position: absolute; top: 8px; left: 8px; display: flex; flex-wrap: wrap; gap: 4px; }
.product-tags li { padding: 2px 6px; border: 1px solid #3c4650; border-radius: 4px; background: rgb(22 24 28 / 88%); color: #d3d8df; font-size: 10px; font-weight: 600; line-height: 1.4; letter-spacing: .02em; text-transform: uppercase; }
.product-tags .tag-new { border-color: #285a68; color: #49d3ee; }
.product-tags .tag-popular { border-color: #6b5426; color: #f0c674; }
.product-tags .tag-seasonal { border-color: #3d5c4d; color: #9fdcb8; }
.product-tags .tag-limited { border-color: #6e3a44; color: #f3a1ad; }
.product-info { padding: 10px; } }
@media (pointer: coarse) { .product-try { min-height: 44px; margin-top: 2px; } }
</style>
