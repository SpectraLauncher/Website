<script setup lang="ts">
const props = defineProps<{
  label: string
  state: ChipState
  excludable?: boolean
  loader?: string
  icon?: string
}>()

const emit = defineEmits<{ toggle: [], exclude: [] }>()

const { t } = useI18n()

const tone = computed(() => ({
  off: 'border-panel-line text-muted',
  included: 'border-primary/50 bg-primary/10 text-primary',
  excluded: 'border-error/50 bg-error/10 text-error',
})[props.state])

const hover = computed(() => props.state === 'off' ? 'hover:bg-white/5 hover:text-highlighted' : '')
</script>

<template>
  <span
    class="inline-flex h-7 max-w-full items-stretch overflow-hidden rounded-lg border text-xs font-semibold transition-colors"
    :class="tone"
  >
    <button
      type="button"
      class="flex min-w-0 cursor-pointer items-center gap-1.5 px-2 transition-colors"
      :class="hover"
      :style="{ color: loader && state !== 'excluded' ? CATALOG_LOADER_COLORS[loader] : undefined }"
      :aria-pressed="state === 'included'"
      @click="emit('toggle')"
    >
      <IconLoader v-if="loader && state !== 'excluded'" :name="loader" />
      <UIcon v-else-if="icon && state !== 'excluded'" :name="icon" class="size-3.5 shrink-0" />
      <UIcon v-else-if="state === 'included'" name="i-uil-check" class="size-3.5 shrink-0" />
      <UIcon v-else-if="state === 'excluded'" name="i-uil-ban" class="size-3.5 shrink-0" />
      <span class="truncate" :class="state === 'excluded' && 'line-through'">{{ label }}</span>
    </button>
    <button
      v-if="excludable"
      type="button"
      class="grid w-7 shrink-0 cursor-pointer place-items-center border-l border-inherit transition-colors"
      :class="state === 'off' ? 'text-dimmed hover:bg-white/5 hover:text-error' : 'hover:bg-white/5'"
      :aria-label="t('catalog.filter.exclude', { option: label })"
      :aria-pressed="state === 'excluded'"
      @click="emit('exclude')"
    >
      <UIcon name="i-uil-ban" class="size-3.5" />
    </button>
  </span>
</template>
