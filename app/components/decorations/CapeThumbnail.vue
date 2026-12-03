<script setup lang="ts">
import { capeLayout } from '~~/shared/utils/cape-design'
defineProps<{ src: string, label: string }>()
const size = ref({ width: 220, height: 106.25 })
function loaded(event: Event) {
  const image = event.target as HTMLImageElement
  const layout = capeLayout(image.naturalWidth, image.naturalHeight)
  if (layout) size.value = { width: layout.width * 10, height: layout.height / 16 * 100 }
}
</script>

<template>
  <span class="cape-thumbnail"><img :src="src" :alt="label" :style="{ width: `${size.width}%`, height: `${size.height}%` }" loading="lazy" @load="loaded"></span>
</template>

<style scoped>
.cape-thumbnail { position: relative; display: block; width: 40px; aspect-ratio: 10 / 16; overflow: hidden; }
img { position: absolute; top: -6.25%; left: -10%; max-width: none; image-rendering: pixelated; }
</style>
