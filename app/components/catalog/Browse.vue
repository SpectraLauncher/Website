<script setup lang="ts">
const props = defineProps<{
  type?: ProjectType
  prefix: string
  title: string
  sub: string
  icon: string
}>()

const { t, te, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const { count } = useCatalogFormat()

const forServers = props.type === 'server'
const DEFAULT_SORT = forServers ? 'relevance' : 'downloads'
const SORTS: readonly string[] = forServers
  ? ['relevance', 'plays', 'players', 'follows', 'created', 'updated']
  : ['relevance', 'downloads', 'updated', 'created']
const DEFAULTS = (props.type && DEFAULT_FILTERS[props.type]) || {}
const isDefault = (key: string, values: readonly string[] = []) => (DEFAULTS[key] ?? []).join() === values.join()
const PER_PAGE = [20, 50, 100]

const list = (value: unknown): string[] =>
  String(value ?? '').split(',').map(v => v.trim()).filter(Boolean)

// Every control writes to the query string, so a filtered listing is a link
// someone can send, and the back button walks the filters rather than the page.
const query = ref(String(route.query.q ?? ''))
const picked = reactive<Record<string, string[]>>(
  Object.fromEntries(Object.keys(FILTER_PARAMS).map(key => [key, route.query[key] === undefined ? [...DEFAULTS[key] ?? []] : list(route.query[key]).filter(value => value !== 'any')])))
const showAllVersions = ref(route.query.h === '1')

const sort = ref(SORTS.includes(String(route.query.sort)) ? String(route.query.sort) : DEFAULT_SORT)
const perPage = ref(PER_PAGE.includes(Number(route.query.per)) ? Number(route.query.per) : 20)
const layout = ref(route.query.view === 'grid' ? 'grid' : 'rows')
const page = ref(Math.max(1, Number(route.query.page) || 1))

const filtersOpen = ref(false)

const sections = computed(() => filterSections(props.type))
const keys = computed(() => filterKeys(sections.value))

const CARDS = ['compatibility', 'content', 'advanced'] as const
const cards = computed(() => CARDS
  .map(card => ({ card, sections: sections.value.filter(section => section.card === card) }))
  .filter(group => group.sections.length))

// A loader filter and a platform filter write to the same key, so what a
// section holds is the picked values that are its own options.
function own(section: FilterSection, key?: string): string[] {
  const values = key ? picked[key] ?? [] : []
  return section.options.length ? values.filter(value => section.options.includes(value)) : values
}

const sectionCount = (section: FilterSection) => own(section, section.include).length + own(section, section.exclude).length

function clearSection(section: FilterSection) {
  for (const key of [section.include, section.exclude]) {
    if (key) picked[key] = (picked[key] ?? []).filter(value => !own(section, key).includes(value))
  }
}

const activeCount = computed(() => keys.value.reduce((total, key) => total + (isDefault(key, picked[key]) ? 0 : picked[key]?.length || 1), 0))

const advancedOpen = ref(sections.value.some(section => section.card === 'advanced' && sectionCount(section)))
const advancedCounts = computed(() => {
  const advanced = sections.value.filter(section => section.card === 'advanced')
  return {
    included: advanced.reduce((n, section) => n + own(section, section.include).length, 0),
    excluded: advanced.reduce((n, section) => n + own(section, section.exclude).length, 0),
  }
})

const QUICK_CHIPS = 8
const MIN_HIDDEN = 3
const expandedSections = ref<string[]>([])
const needles = reactive<Record<string, string>>({})

// Picked chips always stay in view; the rest fold away once enough of them
// would, as there is no point hiding two chips behind a button.
function shownOptions(section: FilterSection): readonly string[] {
  if (section.searchable) {
    const needle = (needles[section.key] ?? '').trim().toLocaleLowerCase(locale.value)
    return sortedLanguages(section.options, locale.value)
      .filter(option => !needle || label(section, option).toLocaleLowerCase(locale.value).includes(needle))
  }
  if (expandedSections.value.includes(section.key)) return section.options
  const tail = section.options.slice(QUICK_CHIPS).filter(option => chipState(section, picked, option) === 'off')
  if (tail.length < MIN_HIDDEN) return section.options
  return section.options.filter((option, index) => index < QUICK_CHIPS || chipState(section, picked, option) !== 'off')
}

function toggleExpanded(key: string) {
  expandedSections.value = expandedSections.value.includes(key)
    ? expandedSections.value.filter(k => k !== key)
    : [...expandedSections.value, key]
}

function label(section: FilterSection, value: string): string {
  if (section.searchable) return languageName(value, locale.value)
  const key = section.labelKey ? `${section.labelKey}.${value}` : ''
  return key && te(key) ? t(key) : value
}

const chips = computed(() => sections.value.flatMap(section =>
  ([['include', section.include], ['exclude', section.exclude]] as const).flatMap(([mode, key]) =>
    own(section, key).map(value => ({
      id: `${section.key}:${mode}:${value}`,
      label: label(section, value),
      excluded: mode === 'exclude',
      remove: () => { picked[key!] = picked[key!]!.filter(v => v !== value) },
    })))))

const { data: gameVersions } = useFetch<{ versions: Array<{ id: string, type: string }> }>('/api/catalog/game-versions', {
  server: false,
  lazy: true,
  default: () => ({ versions: [] }),
})

const { data, pending, error, refresh } = await useFetch<{ hits: CatalogHit[], total: number }>(
  '/api/catalog/search',
  {
    query: computed(() => ({
      type: props.type,
      actions: '1',
      q: query.value || undefined,
      ...searchFilters(Object.fromEntries(keys.value.map(key => [key, picked[key] ?? []]))),
      sort: sort.value,
      offset: (page.value - 1) * perPage.value,
      limit: perPage.value,
    })),
  },
)

function updateFollowing(hit: CatalogHit, following: boolean) {
  if (!data.value) return
  data.value = {
    ...data.value,
    hits: data.value.hits.map((entry) => {
      if (entry.id !== hit.id || Boolean(entry.following) === following) return entry
      return { ...entry, following, follows: Math.max(0, entry.follows + (following ? 1 : -1)) }
    }),
  }
}

function sync(resetPage = true) {
  if (resetPage) page.value = 1

  router.replace({
    query: {
      q: query.value || undefined,
      ...Object.fromEntries(keys.value.map(key => [key, isDefault(key, picked[key]) ? undefined : picked[key]?.join(',') || 'any'])),
      h: showAllVersions.value ? '1' : undefined,
      sort: sort.value === DEFAULT_SORT ? undefined : sort.value,
      per: perPage.value === 20 ? undefined : perPage.value,
      view: layout.value === 'rows' ? undefined : layout.value,
      page: page.value > 1 ? page.value : undefined,
    },
  })
}

watch([picked, sort, perPage], () => sync(), { deep: true })
watch([layout, showAllVersions], () => sync(false))
watch(page, () => {
  sync(false)
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
})

function clearFilters() {
  for (const key of keys.value) picked[key] = [...DEFAULTS[key] ?? []]
}

const seoTitle = computed(() => te(`catalogSeo.${props.prefix}`) ? t(`catalogSeo.${props.prefix}`) : props.title)
useSeoMeta({
  title: () => seoTitle.value,
  description: () => props.sub,
  // A filtered or paged listing is the same content sliced differently, so only
  // the bare listing is worth indexing.
  robots: () => (activeCount.value || page.value > 1 || query.value ? 'noindex, follow' : 'index, follow'),
})
defineOgImage('Spectra', { title: () => seoTitle.value, description: () => props.sub })
</script>

<template>
  <UiPageShell>
    <CatalogTabs :current="type" :depends-on="picked.dep?.join(',')" />

    <UiPageHeader :title="title" :description="sub" class="pt-8" />

    <div class="grid gap-5 lg:grid-cols-[264px_1fr]">
      <aside class="space-y-3 lg:block" :class="filtersOpen ? 'block' : 'hidden'">
        <UiPanel v-for="group in cards" :key="group.card" class="py-2">
          <button
            v-if="group.card === 'advanced'"
            type="button"
            class="flex w-full cursor-pointer items-center gap-1.5 px-4 py-2 text-left"
            :aria-expanded="advancedOpen"
            @click="advancedOpen = !advancedOpen"
          >
            <span class="text-sm font-semibold text-highlighted">{{ t('catalog.filter.advanced') }}</span>
            <template v-if="!advancedOpen">
              <span
                v-if="advancedCounts.included"
                class="rounded-md border border-primary/50 bg-primary/10 px-1.5 text-xs font-semibold tabular-nums text-primary"
              >{{ advancedCounts.included }}</span>
              <span
                v-if="advancedCounts.excluded"
                class="rounded-md border border-error/50 bg-error/10 px-1.5 text-xs font-semibold tabular-nums text-error"
              >{{ advancedCounts.excluded }}</span>
            </template>
            <UIcon
              name="i-uil-angle-down"
              class="ml-auto size-5 shrink-0 text-dimmed transition-transform"
              :class="advancedOpen && 'rotate-180'"
            />
          </button>

          <template v-if="group.card !== 'advanced' || advancedOpen">
            <section v-for="section in group.sections" :key="section.key" class="px-4 py-2">
              <div class="mb-2 flex h-6 items-center gap-2">
                <h3
                  class="min-w-0 flex-1 truncate font-semibold"
                  :class="group.card === 'advanced' ? 'text-xs text-dimmed' : 'text-sm text-highlighted'"
                >{{ t(section.title) }}</h3>
                <button
                  v-if="sectionCount(section)"
                  type="button"
                  class="cursor-pointer text-xs font-medium text-dimmed transition-colors hover:text-highlighted"
                  @click="clearSection(section)"
                >{{ t('catalog.filter.clear') }}</button>
              </div>

              <CatalogVersionFilter
                v-if="section.kind === 'versions'"
                v-model="picked.v!"
                v-model:show-all="showAllVersions"
                :versions="gameVersions.versions"
              />
              <CatalogDependsOnFilter
                v-else-if="section.kind === 'project'"
                v-model="picked.dep!"
              />
              <div v-else class="flex flex-wrap gap-1.5" :class="section.searchable && 'max-h-52 overflow-y-auto'">
                <UInput v-if="section.searchable" v-model="needles[section.key]" size="sm" icon="i-uil-search"
                  class="sticky top-0 z-10 w-full bg-panel" :placeholder="t('catalog.search')" :aria-label="`${t('catalog.search')}: ${t(section.title)}`" />
                <CatalogFilterChip
                  v-for="option in shownOptions(section)"
                  :key="option"
                  :label="label(section, option)"
                  :state="chipState(section, picked, option)"
                  :excludable="!!section.include && !!section.exclude"
                  :loader="section.marks === 'loader' ? option : undefined"
                  :icon="section.icons?.[option]"
                  @toggle="toggleChip(section, picked, option)"
                  @exclude="toggleChip(section, picked, option, true)"
                />
                <button
                  v-if="!section.searchable && (expandedSections.includes(section.key) || shownOptions(section).length < section.options.length)"
                  type="button"
                  class="h-7 cursor-pointer rounded-lg px-2 text-xs font-semibold text-dimmed transition-colors hover:bg-white/5 hover:text-highlighted"
                  @click="toggleExpanded(section.key)"
                >
                  {{ expandedSections.includes(section.key)
                    ? t('catalog.showLess')
                    : t('catalog.filter.moreCount', { n: section.options.length - shownOptions(section).length }) }}
                </button>
              </div>
            </section>
          </template>
        </UiPanel>
      </aside>

      <main class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <UInput
            v-model="query"
            size="lg"
            class="min-w-48 flex-1"
            icon="i-uil-search"
            :placeholder="t('catalog.searchPlaceholder')"
            @keyup.enter="sync()"
          />

          <UButton
            class="lg:hidden"
            size="lg"
            variant="subtle"
            color="neutral"
            icon="i-uil-slider-h"
            :label="activeCount ? String(activeCount) : ''"
            :aria-label="t('catalog.filters')"
            @click="filtersOpen = !filtersOpen"
          />

          <USelect
            v-model="sort"
            size="lg"
            class="w-44"
            :items="SORTS.map(value => ({ value, label: t(`catalog.sort.${value}`) }))"
            value-key="value"
          />

          <USelect
            v-model="perPage"
            size="lg"
            class="w-24"
            :items="PER_PAGE.map(value => ({ value, label: String(value) }))"
            value-key="value"
          />

          <div class="flex gap-1 rounded-xl border border-panel-line bg-panel p-1">
            <button
              v-for="mode in ['grid', 'rows']"
              :key="mode"
              type="button"
              class="cursor-pointer rounded-lg px-3 py-2 transition-colors"
              :class="layout === mode ? 'bg-white/10 text-highlighted' : 'text-dimmed hover:bg-white/5'"
              :aria-label="t(`catalog.layout.${mode}`)"
              :aria-pressed="layout === mode"
              @click="layout = mode"
            >
              <UIcon :name="mode === 'grid' ? 'i-uil-apps' : 'i-uil-web-section-alt'" class="size-4" />
            </button>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap items-center gap-2">
          <p v-if="data" class="text-sm text-dimmed">{{ t('catalog.results', { n: count(data.total) }) }}</p>

          <span
            v-for="chip in chips"
            :key="chip.id"
            class="inline-flex h-7 items-center gap-1.5 rounded-full border py-0 pl-3 pr-1 text-xs font-semibold"
            :class="chip.excluded ? 'border-error/40 bg-error/10 text-error' : 'border-primary/40 bg-primary/10 text-primary'"
          >
            <span :class="chip.excluded && 'line-through'">{{ chip.label }}</span>
            <button
              type="button"
              class="grid size-5 cursor-pointer place-items-center rounded-full transition-colors hover:bg-white/10"
              :aria-label="t('catalog.clearFilters')"
              @click="chip.remove()"
            >
              <UIcon name="i-uil-times" class="size-3" />
            </button>
          </span>

          <button
            v-if="chips.length > 1"
            type="button"
            class="cursor-pointer text-xs font-semibold text-dimmed transition-colors hover:text-highlighted"
            @click="clearFilters"
          >{{ t('catalog.clearFilters') }}</button>
        </div>

        <ul
          v-if="data?.hits.length"
          class="mt-4"
          :class="layout === 'grid' ? 'grid gap-3 sm:grid-cols-2 2xl:grid-cols-3' : 'space-y-3'"
        >
          <li v-for="hit in data.hits" :key="hit.id">
            <CatalogCard v-if="layout === 'grid'" :hit="hit" :fallback-icon="icon" @follow="updateFollowing(hit, $event)" />
            <CatalogRow v-else :hit="hit" :fallback-icon="icon" @follow="updateFollowing(hit, $event)" />
          </li>
        </ul>

        <UAlert v-else-if="error && !pending" class="mt-4" color="error" variant="subtle"
          icon="i-uil-exclamation-triangle" :description="t('auth.genericError')">
          <template #actions>
            <UButton size="sm" color="error" variant="outline" :label="t('workspace.retry')" @click="refresh()" />
          </template>
        </UAlert>
        <div v-else-if="!pending" class="mt-16 text-center">
          <UIcon name="i-uil-search" class="mx-auto size-10 text-dimmed" />
          <p class="mt-3 text-muted">{{ t('catalog.empty') }}</p>
          <UButton
            v-if="activeCount"
            class="mt-4"
            variant="subtle"
            color="neutral"
            :label="t('catalog.clearFilters')"
            @click="clearFilters"
          />
        </div>

        <UPagination
          v-if="data && data.total > perPage"
          v-model:page="page"
          class="mt-8 justify-center"
          :total="data.total"
          :items-per-page="perPage"
        />
      </main>
    </div>
  </UiPageShell>
</template>
