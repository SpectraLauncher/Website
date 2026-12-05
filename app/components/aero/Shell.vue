<script setup lang="ts">
withDefaults(defineProps<{ width?: string }>(), { width: '1320px' })
</script>

<template>
  <AeroPage class="aero-workspace">
    <AeroBand />
    <section class="body" :style="{ '--shell-width': width }"><slot /></section>
    <slot name="after" />
  </AeroPage>
</template>

<style scoped>
.body { position: relative; width: min(var(--shell-width), calc(100% - 32px)); margin: 0 auto; padding: 112px 0 64px; }
@media (max-width: 1023px) { .body { padding-top: 96px; } }
</style>
