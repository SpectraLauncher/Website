<script setup lang="ts">
import type { Decoration } from '~~/shared/utils/decorations'

const props = withDefaults(defineProps<{ item: Decoration, alternate?: boolean, size?: number, decorative?: boolean }>(), { alternate: false, size: 512, decorative: false })
const error = ref(false)
const attempt = ref(0)
const image = computed(() => {
  const hash = props.item.assetUrl?.match(/^\/api\/catalog\/decorations\/files\/([a-f0-9]{128})\/bundle\.spectra-cosmetic$/)?.[1]
  return hash ? `/api/catalog/decorations/renders/${hash}/${props.alternate ? 'alternate' : 'primary'}.png?v=5&size=${props.size}${attempt.value ? `&retry=${attempt.value}` : ''}` : ''
})
watch(image, () => { error.value = false })
</script>

<template>
  <div class="decoration-render" :aria-hidden="decorative || undefined">
    <img v-if="image && !error" :src="image" :width="size" :height="size" :alt="decorative ? '' : `${item.title} on a character, with studio lighting and a soft shadow`" decoding="async" loading="lazy" draggable="false" @error="error = true" />
    <div v-if="(error || !image) && !decorative" class="render-state" role="status">Render unavailable. <button type="button" @click="attempt++">Try again</button></div>
  </div>
</template>

<style scoped>
.decoration-render { position: relative; width: 100%; height: 100%; min-width: 0; min-height: 0; }
img { display: block; width: 100%; height: 100%; object-fit: contain; }
.render-state { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 8px; padding: 16px; color: var(--ui-text-muted); font-size: 13px; text-align: center; }
.render-state button { text-decoration: underline; text-underline-offset: 3px; }
</style>
