<script setup lang="ts">
import type { AeroFilterOption } from '~/utils/aero'
defineProps<{ options: AeroFilterOption[], label: string }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <div class="aero-filters" role="group" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.id"
      type="button"
      class="filter"
      :aria-pressed="model === option.id"
      @click="model = option.id"
    >
      {{ option.label }}<span v-if="option.count !== undefined">{{ option.count }}</span><em v-if="option.note">{{ option.note }}</em>
    </button>
  </div>
</template>

<style scoped>
.aero-filters { display: flex; flex-wrap: wrap; gap: 8px; }
.filter { display: inline-flex; flex: none; align-items: center; gap: 8px; height: 38px; padding: 0 14px; border: 1px solid var(--aero-line); border-radius: 999px; background: rgb(255 255 255 / 4%); color: var(--aero-soft); font: 600 .92rem var(--aero-display); cursor: pointer; transition: background .2s, color .2s, border-color .2s; }
.filter span { color: var(--aero-muted); font-size: .78rem; font-variant-numeric: tabular-nums; }
.filter:hover { background: rgb(255 255 255 / 8%); color: #fff; }
.filter[aria-pressed=true] { background: var(--aero-accent); border-color: var(--aero-accent); color: var(--aero-accent-ink); }
.filter[aria-pressed=true] span { color: rgb(0 17 28 / 65%); }
.filter em { padding: 2px 6px; border-radius: 6px; background: rgb(255 255 255 / 8%); font-size: .72rem; font-style: normal; }
@media (max-width: 560px) { .aero-filters { flex-wrap: nowrap; overflow-x: auto; margin-inline: -24px; padding-inline: 24px; scrollbar-width: none; } }
@media (pointer: coarse) { .filter { height: 44px; } }
</style>
