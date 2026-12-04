<script setup lang="ts">
withDefaults(defineProps<{ tone?: 'dusk' | 'night', stars?: number, seed?: number, tag?: string }>(), { tone: 'dusk', stars: 60, seed: 7, tag: 'section' })
</script>

<template>
  <component :is="tag" class="aero-sky" :class="`tone-${tone}`">
    <AeroStars v-if="stars" :count="stars" :seed="seed" />
    <div class="aero-sky-scenery" aria-hidden="true"><slot name="scenery" /></div>
    <slot />
  </component>
</template>

<style scoped>
.aero-sky { position: relative; isolation: isolate; overflow: clip; }
.tone-dusk { background: var(--aero-sky-dusk); }
.tone-night { background: var(--aero-sky-night); }
.aero-sky-scenery { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
.aero-sky > :not(.aero-sky-scenery):not(.aero-stars) { position: relative; z-index: 1; }
</style>
