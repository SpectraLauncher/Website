<script setup lang="ts">
withDefaults(defineProps<{ tone?: 'neutral' | 'free' | 'accent' | 'violet' | 'warm' | 'rose', size?: 'sm' | 'md' }>(), { tone: 'neutral', size: 'md' })
</script>

<template>
  <span class="aero-chip" :class="[tone, size]"><slot /></span>
</template>

<style scoped>
.aero-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border: 1px solid var(--aero-line); border-radius: 999px; background: rgb(255 255 255 / 6%); color: var(--aero-soft); font-size: .82rem; font-weight: 600; line-height: 1.2; white-space: nowrap; }
.free { color: #8ff0bd; background: rgb(69 221 142 / 10%); border-color: rgb(69 221 142 / 25%); }
.accent { color: #8fe0ff; background: rgb(0 188 255 / 10%); border-color: rgb(0 188 255 / 28%); }
.violet { color: #c9bcff; background: rgb(155 132 255 / 12%); border-color: rgb(155 132 255 / 30%); }
.warm { color: #ffd2a6; background: rgb(255 180 107 / 10%); border-color: rgb(255 180 107 / 30%); }
.rose { color: #f8bcc8; background: rgb(243 161 173 / 10%); border-color: rgb(243 161 173 / 30%); }
.sm { padding: 3px 9px; font-size: .74rem; }
</style>
