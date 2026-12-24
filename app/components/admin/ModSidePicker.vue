<script setup lang="ts">
import type { ModSide } from '~~/shared/utils/mod-sides'

defineProps<{ name: string, side?: ModSide, disabled?: boolean }>()
const emit = defineEmits<{ pick: [side: ModSide] }>()

const { t } = useI18n()

const SIDES: { value: ModSide, icon: string }[] = [
  { value: 'client', icon: 'i-uil-desktop' },
  { value: 'server', icon: 'i-uil-server' },
  { value: 'both', icon: 'i-uil-exchange' },
]
</script>

<template>
  <div class="flex shrink-0 gap-1" role="group" :aria-label="t('modSides.sideOf', { name })">
    <UButton
      v-for="entry in SIDES"
      :key="entry.value"
      size="sm"
      :color="side === entry.value ? 'primary' : 'neutral'"
      :variant="side === entry.value ? 'subtle' : 'ghost'"
      :icon="entry.icon"
      :label="t(`modSides.sides.${entry.value}`)"
      :aria-pressed="side === entry.value"
      :disabled="disabled"
      @click="emit('pick', entry.value)"
    />
  </div>
</template>
