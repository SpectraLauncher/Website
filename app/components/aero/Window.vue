<script setup lang="ts">
defineProps<{ title?: string, src?: string, alt?: string, width?: number, height?: number }>()
</script>

<template>
  <figure class="aero-window snow-cap">
    <div class="bar" aria-hidden="true"><i /><i /><i /><span>{{ title }}</span></div>
    <slot><img :src="src" :alt="alt" :width="width" :height="height" loading="lazy"></slot>
  </figure>
</template>

<style scoped>
.aero-window { position: relative; margin: 0; overflow: hidden; border: 1px solid rgb(255 255 255 / 12%); border-radius: 16px; background: #0f1013; box-shadow: 0 50px 120px -40px rgb(0 0 0 / 90%), 0 0 0 8px rgb(255 255 255 / 3%); }
.bar { display: flex; align-items: center; gap: 7px; height: 34px; padding: 0 14px; border-bottom: 1px solid #262a2f; background: #16181c; color: #8d939c; font-size: .78rem; }
.bar i { width: 11px; height: 11px; border-radius: 50%; background: #2c3036; }
.bar span { margin-left: 10px; }
.aero-window :deep(img) { display: block; width: 100%; height: auto; }
</style>
