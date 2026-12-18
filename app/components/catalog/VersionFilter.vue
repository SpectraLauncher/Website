<script setup lang="ts">
const props = defineProps<{
  versions: Array<{ id: string, type: string }>
}>()

const picked = defineModel<string[]>({ required: true })
const showAll = defineModel<boolean>('showAll', { default: false })

const { t } = useI18n()

const QUICK = 7

const search = ref('')
const expanded = ref(false)

const pool = computed(() => props.versions
  .filter(v => showAll.value || v.type === 'release')
  .map(v => v.id))

const visible = computed(() => {
  const needle = search.value.trim().toLowerCase()
  if (needle) return pool.value.filter(id => id.toLowerCase().includes(needle))
  if (expanded.value) return pool.value
  const quick = pool.value.slice(0, QUICK)
  return [...quick, ...picked.value.filter(id => !quick.includes(id))]
})

const hasMore = computed(() => !search.value && pool.value.length > QUICK)

function toggle(id: string) {
  picked.value = picked.value.includes(id) ? picked.value.filter(v => v !== id) : [...picked.value, id]
}
</script>

<template>
  <div class="space-y-2">
    <UInput v-model="search" size="sm" icon="i-uil-search" class="w-full" :placeholder="t('catalog.searchVersions')" />

    <div
      class="grid grid-cols-4 gap-1.5"
      :class="(expanded || search) && 'max-h-64 overflow-y-auto pr-1'"
    >
      <button
        v-for="id in visible"
        :key="id"
        type="button"
        class="h-7 min-w-0 cursor-pointer truncate rounded-lg border px-1 text-xs font-semibold transition-colors"
        :class="picked.includes(id)
          ? 'border-primary/50 bg-primary/10 text-primary'
          : 'border-panel-line text-muted hover:bg-white/5 hover:text-highlighted'"
        :aria-pressed="picked.includes(id)"
        :title="id"
        @click="toggle(id)"
      >{{ id }}</button>

      <button
        v-if="hasMore && !expanded"
        type="button"
        class="h-7 cursor-pointer rounded-lg text-xs font-semibold text-dimmed transition-colors hover:bg-white/5 hover:text-highlighted"
        @click="expanded = true"
      >{{ t('catalog.filter.more') }}</button>
    </div>

    <p v-if="search && !visible.length" class="text-xs text-dimmed">{{ t('catalog.noVersionsFound') }}</p>

    <div v-if="expanded || search" class="flex items-center justify-between gap-2">
      <label class="flex cursor-pointer items-center gap-2 text-xs text-muted">
        <input v-model="showAll" type="checkbox" class="size-3.5 accent-primary">
        {{ t('catalog.filter.showAllVersions') }}
      </label>
      <button
        v-if="expanded"
        type="button"
        class="cursor-pointer text-xs font-semibold text-dimmed transition-colors hover:text-highlighted"
        @click="expanded = false"
      >{{ t('catalog.filter.less') }}</button>
    </div>
  </div>
</template>
