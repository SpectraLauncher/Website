<script setup lang="ts">
withDefaults(defineProps<{ width?: number, height?: number, alpha?: number, seconds?: number }>(), { width: 300, height: 28, alpha: 0.12, seconds: 120 })
</script>

<template>
  <span class="aero-cloud" :style="{ '--w': `${width}px`, '--h': `${height}px`, '--a': alpha, '--t': `${seconds}s` }" aria-hidden="true" />
</template>

<style scoped>
.aero-cloud { position: absolute; width: var(--w); height: var(--h); background: rgb(255 255 255 / var(--a)); animation: aero-drift var(--t) linear infinite alternate; }
.aero-cloud::before { content: ''; position: absolute; left: 22%; bottom: 100%; width: 46%; height: 100%; background: inherit; }
</style>
