<script setup lang="ts">
withDefaults(defineProps<{ icon?: string, title: string, text?: string, level?: 'h1' | 'h2' | 'p' }>(), { icon: 'i-pixelarticons-search', level: 'p' })
</script>

<template>
  <AeroPanel class="aero-empty" pad="lg">
    <UIcon :name="icon" class="icon" aria-hidden="true" />
    <component :is="level" class="title">{{ title }}</component>
    <p v-if="text" class="aero-muted">{{ text }}</p>
    <div v-if="$slots.default" class="actions"><slot /></div>
  </AeroPanel>
</template>

<style scoped>
.aero-empty { display: grid; justify-items: center; gap: 8px; padding-block: 48px; text-align: center; }
.icon { width: 32px; height: 32px; margin-bottom: 6px; color: var(--aero-muted); }
.title { margin: 0; font-size: 1.15rem; font-weight: 700; }
h1.title { font-size: 1.8rem; }
.actions { display: flex; gap: 8px; margin-top: 10px; }
</style>
