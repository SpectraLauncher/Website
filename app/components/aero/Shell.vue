<script setup lang="ts">
withDefaults(defineProps<{ width?: string }>(), { width: '1320px' })
</script>

<template>
  <AeroPage class="aero-workspace">
    <div class="band" aria-hidden="true"><AeroStars :count="28" :seed="3" /></div>
    <section class="body" :style="{ '--shell-width': width }"><slot /></section>
    <slot name="after" />
  </AeroPage>
</template>

<style scoped>
.band { position: absolute; inset: 0 0 auto; height: 300px; background: var(--aero-sky-night); opacity: .75; mask-image: linear-gradient(#000 25%, transparent); pointer-events: none; }
.body { position: relative; width: min(var(--shell-width), calc(100% - 32px)); margin: 0 auto; padding: 112px 0 64px; }
@media (max-width: 1023px) { .body { padding-top: 96px; } }
</style>
