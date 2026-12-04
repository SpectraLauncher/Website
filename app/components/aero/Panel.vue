<script setup lang="ts">
withDefaults(defineProps<{ tag?: string, glass?: boolean, pad?: 'none' | 'sm' | 'md' | 'lg' }>(), { tag: 'div', pad: 'md' })
</script>

<template>
  <component :is="tag" class="aero-panel" :class="[`pad-${pad}`, { glass }]"><slot /></component>
</template>

<style scoped>
.aero-panel { border: 1px solid var(--aero-line); border-radius: var(--aero-r-lg); background: linear-gradient(180deg, rgb(255 255 255 / 3.5%), transparent 40%), var(--aero-panel); }
.glass { background: rgb(22 24 31 / 88%); backdrop-filter: blur(14px); }
.pad-sm { padding: 16px; }
.pad-md { padding: 24px; }
.pad-lg { padding: 28px; }
@media (max-width: 560px) { .pad-lg { padding: 20px; } }
</style>
