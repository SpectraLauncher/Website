<script setup lang="ts">
import type { ModSide } from '~~/shared/utils/mod-sides'

defineProps<{ name: string, about: string, icon?: string | null, side?: ModSide, disabled?: boolean }>()
defineEmits<{ pick: [side: ModSide] }>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-3 border-b border-raised-line px-4 py-2.5 last:border-b-0">
    <UAvatar v-if="icon !== undefined" :src="icon ?? undefined" :alt="name" icon="i-uil-puzzle-piece" size="lg" class="rounded-lg" />
    <div class="min-w-48 flex-1">
      <p class="truncate text-sm font-medium text-highlighted">{{ name }}</p>
      <p class="break-words text-xs text-muted">{{ about }}</p>
    </div>
    <AdminModSidePicker :name="name" :side="side" :disabled="disabled" @pick="next => $emit('pick', next)" />
    <slot />
  </div>
</template>
