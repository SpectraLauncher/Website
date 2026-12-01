<script setup lang="ts">
import { decorationPrice, DECORATION_CATEGORIES, type Decoration } from '~~/shared/utils/decorations'
import DecorationsRender from './Render.vue'

const props = defineProps<{ item: Decoration }>()
const localePath = useLocalePath()
const category = computed(() => DECORATION_CATEGORIES.find(category => category.id === props.item.slot)?.label)
</script>

<template>
  <article class="decoration-product">
    <NuxtLink :prefetch="false" :to="localePath(`/decorations/${item.slug}`)" class="product-image" :aria-label="`View ${item.title}`">
      <DecorationsRender :item="item" :size="512" />
    </NuxtLink>
    <div class="product-info">
      <p class="product-category">{{ category }}</p>
      <div class="product-title"><h3><NuxtLink :prefetch="false" :to="localePath(`/decorations/${item.slug}`)">{{ item.title }}</NuxtLink></h3><span>{{ decorationPrice(item) }}</span></div>
      <NuxtLink :prefetch="false" :to="localePath(`/dashboard/decorations?try=${item.slug}`)" class="product-try">Try on <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></NuxtLink>
    </div>
  </article>
</template>

<style scoped>
.decoration-product { min-width: 0; overflow: hidden; background: #202328; border: 1px solid #2e343c; border-radius: 12px; transition: border-color .16s ease; }
.decoration-product:hover { border-color: #52717d; }
.product-image { display: block; position: relative; height: 260px; }
.product-placeholder { position: absolute; inset: 0; display: grid; place-items: center; color: #b5bdc9; font-size: 13px; }
.product-info { padding: 18px; border-top: 1px solid #2e343c; }
.product-category { color: #b5bdc9; font-size: 12px; margin-bottom: 7px; }
.product-title { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
h3 { font-size: 16px; font-weight: 600; color: #f4f5f7; }.product-title > span { flex-shrink: 0; font-size: 14px; color: #bce7d7; }
.product-try { display: inline-flex; align-items: center; gap: 10px; margin-top: 17px; color: #45d0ed; font-size: 13px; font-weight: 600; }
@media (max-width: 640px) { .product-image { height: 230px; } .product-info { padding: 14px; } }
</style>
