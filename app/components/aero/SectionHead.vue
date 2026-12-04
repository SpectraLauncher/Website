<script setup lang="ts">
withDefaults(defineProps<{ center?: boolean, level?: 'h1' | 'h2' | 'h3', size?: 'display' | 'headline' | 'title' }>(), { level: 'h2', size: 'headline' })
</script>

<template>
  <header class="aero-section-head" :class="{ center }">
    <div class="copy">
      <component :is="level" :class="`aero-${size}`"><slot /></component>
      <p v-if="$slots.lede" class="aero-lede"><slot name="lede" /></p>
    </div>
    <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
  </header>
</template>

<style scoped>
.aero-section-head { display: flex; justify-content: space-between; align-items: end; gap: 16px 32px; flex-wrap: wrap; margin-bottom: 40px; }
.copy { display: grid; gap: 14px; max-width: 760px; }
.center { justify-content: center; text-align: center; }
.center .copy { justify-items: center; }
.actions { display: flex; gap: 8px; }
.aero-title + .aero-lede { font-size: .95rem; color: var(--aero-muted); }
</style>
