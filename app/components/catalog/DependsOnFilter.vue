<script setup lang="ts">
const props = defineProps<{ type: string }>()

const picked = defineModel<string[]>({ required: true })

const { t } = useI18n()

const search = ref('')
const hits = ref<CatalogHit[]>([])
const known = reactive<Record<string, CatalogHit>>({})

let timer: ReturnType<typeof setTimeout> | undefined
let asked = 0

watch(search, (value) => {
  clearTimeout(timer)
  const needle = value.trim()
  if (!needle) {
    hits.value = []
    return
  }
  timer = setTimeout(async () => {
    const ticket = ++asked
    const result = await $fetch<{ hits: CatalogHit[] }>('/api/catalog/search', {
      query: { type: props.type, q: needle, sort: 'relevance', limit: 6 },
    }).catch(() => ({ hits: [] }))
    if (ticket === asked) hits.value = result.hits.filter(hit => !picked.value.includes(hit.slug))
  }, 250)
})

onBeforeUnmount(() => clearTimeout(timer))

function add(hit: CatalogHit) {
  known[hit.slug] = hit
  picked.value = [...picked.value, hit.slug]
  search.value = ''
}

function remove(slug: string) {
  picked.value = picked.value.filter(s => s !== slug)
}
</script>

<template>
  <div class="space-y-2">
    <ul v-if="picked.length" class="space-y-1.5">
      <li
        v-for="slug in picked"
        :key="slug"
        class="flex items-center gap-2 rounded-lg border border-panel-line px-2 py-1.5"
      >
        <img v-if="known[slug]?.icon" :src="known[slug]!.icon!" alt="" class="size-6 shrink-0 rounded-md object-cover">
        <UIcon v-else name="i-uil-cube" class="size-6 shrink-0 text-dimmed" />
        <span class="min-w-0 flex-1 truncate text-sm font-semibold text-highlighted">{{ known[slug]?.title ?? slug }}</span>
        <button
          type="button"
          class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-dimmed transition-colors hover:bg-white/5 hover:text-highlighted"
          :aria-label="t('catalog.clearFilters')"
          @click="remove(slug)"
        >
          <UIcon name="i-uil-times" class="size-3.5" />
        </button>
      </li>
    </ul>

    <div v-if="picked.length < 5" class="relative">
      <UInput v-model="search" size="sm" icon="i-uil-search" class="w-full" :placeholder="t('catalog.filter.searchProject')" />
      <ul
        v-if="hits.length"
        class="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-panel-line bg-raised shadow-lg"
      >
        <li v-for="hit in hits" :key="hit.id">
          <button
            type="button"
            class="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left transition-colors hover:bg-white/5"
            @click="add(hit)"
          >
            <img v-if="hit.icon" :src="hit.icon" alt="" class="size-6 shrink-0 rounded-md object-cover">
            <UIcon v-else name="i-uil-cube" class="size-6 shrink-0 text-dimmed" />
            <span class="min-w-0 flex-1 truncate text-sm text-default">{{ hit.title }}</span>
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
