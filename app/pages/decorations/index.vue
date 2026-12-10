<script setup lang="ts">
import { decorationPrice, DECORATION_CATEGORIES, DECORATION_TAGS, filterDecorations, type Decoration } from '~~/shared/utils/decorations'
import { COLLECTION_TINT, DECORATION_TAG_TONE, decorationCollections } from '../../utils/decoration-collections'

definePageMeta({ middleware: 'decorations' })
useSeoMeta({ title: 'Decorations', description: 'Explore animated decorations, discover sets and try them on in 3D.' })
defineOgImage('Spectra', { title: 'Decorations', description: 'Explore animated decorations, discover sets and try them on in 3D.' })
const route = useRoute()
const router = useRouter()
const localePath = useLocalePath()
if (typeof route.query.bundle === 'string') await navigateTo(localePath(`/decorations/sets/${encodeURIComponent(route.query.bundle)}`), { redirectCode: 301, replace: true })
const { data, status, error, refresh } = await useFetch('/api/catalog/decorations')
const queryValue = (key: string) => typeof route.query[key] === 'string' ? route.query[key] as string : ''
const search = ref(queryValue('q'))
const category = computed(() => queryValue('category') || 'featured')
const tag = computed(() => DECORATION_TAGS.find(item => item.id === queryValue('tag')))
const sort = computed(() => queryValue('sort') === 'name' ? 'name' : 'featured')
const items = computed(() => data.value?.items || [])
const collections = computed(() => decorationCollections(items.value, data.value?.bundles ?? []))
const filtered = computed(() => filterDecorations(items.value, { q: queryValue('q'), category: ['featured', 'sets'].includes(category.value) ? 'all' : category.value, tag: tag.value?.id, sort: sort.value }))
const isGallery = computed(() => !queryValue('q') && category.value === 'featured' && !tag.value)
const isSets = computed(() => category.value === 'sets' && !tag.value)
const shownSets = computed(() => {
  const q = queryValue('q').toLowerCase()
  return collections.value.filter(entry => !q || `${entry.bundle.title} ${entry.items.map(item => item.title).join(' ')}`.toLowerCase().includes(q))
})
const title = computed(() => queryValue('q') ? `Results for “${queryValue('q')}”` : tag.value?.shelf || DECORATION_CATEGORIES.find(item => item.id === category.value)?.label || 'Decorations')
const count = (id: string) => items.value.filter(item => id === 'all' || item.slot === id).length
const filters = computed(() => [
  { id: 'featured', label: 'Featured' },
  ...(collections.value.length ? [{ id: 'sets', label: 'Sets', count: collections.value.length }] : []),
  ...DECORATION_TAGS.map(entry => ({ id: `tag:${entry.id}`, label: entry.label, count: filterDecorations(items.value, { tag: entry.id }).length })).filter(entry => entry.count),
  ...DECORATION_CATEGORIES.filter(entry => entry.id === 'all' || count(entry.id)).map(entry => ({ id: entry.id, label: entry.label, count: count(entry.id) })),
  { id: 'animations', label: 'Animations', note: 'Soon' },
])
const activeFilter = computed({
  get: () => tag.value ? `tag:${tag.value.id}` : category.value,
  set: id => router.replace({ query: { ...(queryValue('q') ? { q: queryValue('q') } : {}), ...(id.startsWith('tag:') ? { tag: id.slice(4) } : id === 'featured' ? {} : { category: id }) } }),
})
const shelves = computed(() => DECORATION_TAGS
  .map(entry => ({ key: entry.id, title: entry.shelf, items: filterDecorations(items.value, { tag: entry.id }), to: { path: localePath('/decorations'), query: { tag: entry.id } } }))
  .filter(shelf => shelf.items.length))
const slotLabel = (item: Decoration) => DECORATION_CATEGORIES.find(entry => entry.id === item.slot)?.label ?? ''
const subtitle = (item: Decoration) => `${slotLabel(item)} · ${decorationPrice(item)}`
const itemPath = (item: Decoration) => localePath(`/decorations/${item.slug}`)
const setPath = (slug: string) => localePath(`/decorations/sets/${slug}`)
const itemTags = (item: Decoration) => DECORATION_TAGS.filter(entry => item.tags?.includes(entry.id))
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, value => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => router.replace({ query: { ...route.query, q: value.trim() || undefined } }), 200)
})
watch(() => route.query.q, () => { if (search.value !== queryValue('q')) search.value = queryValue('q') })
onBeforeUnmount(() => clearTimeout(searchTimer))
</script>

<template>
  <AeroPage>
    <AeroSky tag="header" tone="night" :stars="40" class="catalog-head">
      <div class="aero-wrap">
        <div class="head-row">
          <div>
            <h1 class="aero-display head-title">Decorations</h1>
            <p class="aero-lede">Wings, hats, pets and whole sets. Other Spectra players see them on you in game. They need a premium (bought) Minecraft account: on an offline account only you see your own.</p>
          </div>
          <div class="head-tools">
            <label class="search">
              <UIcon name="i-pixelarticons-search" class="search-icon" aria-hidden="true" />
              <span class="sr-only">Search decorations</span>
              <input v-model="search" class="aero-input" type="search" placeholder="Search wings, hats, sets…" autocomplete="off">
            </label>
            <AeroButton :to="localePath('/dashboard/decorations')" variant="ghost" icon="i-pixelarticons-user">My wardrobe</AeroButton>
          </div>
        </div>
        <AeroFilterPills v-model="activeFilter" :options="filters" label="Decoration categories" />
      </div>
    </AeroSky>

    <main class="aero-wrap catalog-body">
      <AeroEmptyState v-if="error" icon="i-pixelarticons-warning-box" title="Decorations could not load" text="Please try again in a moment." role="alert">
        <AeroButton variant="primary" size="sm" @click="refresh()">Try again</AeroButton>
      </AeroEmptyState>
      <p v-else-if="status === 'pending'" class="aero-muted loading" role="status">Loading decorations…</p>

      <template v-else-if="isGallery && items.length">
        <AeroRail v-if="collections.length" title="Sets" lede="Decorations made to be worn together." :columns="3">
          <template #more><AeroButton variant="ghost" size="sm" :to="{ path: localePath('/decorations'), query: { category: 'sets' } }">All sets</AeroButton></template>
          <AeroSetCard v-for="entry in collections" :key="entry.bundle.id" :to="setPath(entry.bundle.slug)" :title="entry.bundle.title" :items="entry.items.map(item => item.title)" :tint="COLLECTION_TINT[entry.tone]" badge="Set">
            <template #image><DecorationsRender :bundle="entry.bundle" :size="512" decorative /></template>
          </AeroSetCard>
        </AeroRail>
        <AeroRail v-for="shelf in shelves" :key="shelf.key" :title="shelf.title" class="shelf">
          <template #more><AeroButton variant="ghost" size="sm" :to="shelf.to">See all</AeroButton></template>
          <AeroDecoCard v-for="item in shelf.items" :key="item.id" :to="itemPath(item)" :title="item.title" :subtitle="subtitle(item)" :tint="item.channels?.[0]?.default">
            <template #image><DecorationsRender :item="item" :size="512" /></template>
            <template v-if="itemTags(item).length" #badge><AeroChip v-for="entry in itemTags(item)" :key="entry.id" :tone="DECORATION_TAG_TONE[entry.id]" size="sm">{{ entry.label }}</AeroChip></template>
          </AeroDecoCard>
        </AeroRail>
        <section class="shelf">
          <AeroSectionHead size="title">All decorations<template #lede>{{ items.length }} {{ items.length === 1 ? 'decoration' : 'decorations' }}</template></AeroSectionHead>
          <ul class="grid">
            <AeroDecoCard v-for="item in items" :key="item.id" :to="itemPath(item)" :title="item.title" :subtitle="subtitle(item)" :tint="item.channels?.[0]?.default">
              <template #image><DecorationsRender :item="item" :size="512" /></template>
              <template v-if="itemTags(item).length" #badge><AeroChip v-for="entry in itemTags(item)" :key="entry.id" :tone="DECORATION_TAG_TONE[entry.id]" size="sm">{{ entry.label }}</AeroChip></template>
            </AeroDecoCard>
          </ul>
        </section>
      </template>

      <section v-else-if="isSets">
        <AeroSectionHead size="title">Sets<template #lede>Decorations made to be worn together.</template></AeroSectionHead>
        <ul v-if="shownSets.length" class="grid sets">
          <AeroSetCard v-for="entry in shownSets" :key="entry.bundle.id" :to="setPath(entry.bundle.slug)" :title="entry.bundle.title" :items="entry.items.map(item => item.title)" :tint="COLLECTION_TINT[entry.tone]" badge="Set">
            <template #image><DecorationsRender :bundle="entry.bundle" :size="512" decorative /></template>
          </AeroSetCard>
        </ul>
        <AeroEmptyState v-else title="No sets found" text="Try a different name.">
          <AeroButton variant="ghost" size="sm" :to="{ path: localePath('/decorations'), query: { category: 'sets' } }" @click="search = ''">Clear search</AeroButton>
        </AeroEmptyState>
      </section>

      <section v-else>
        <AeroSectionHead size="title">
          {{ title }}
          <template #lede>
            <template v-if="category !== 'animations'">{{ filtered.length }} {{ filtered.length === 1 ? 'decoration' : 'decorations' }}</template>
          </template>
          <template v-if="filtered.length" #actions>
            <USelect v-if="filtered.length" :model-value="sort" :items="[{ label: 'Featured', value: 'featured' }, { label: 'Name: A–Z', value: 'name' }]" aria-label="Sort decorations" size="sm" @update:model-value="router.replace({ query: { ...route.query, sort: $event } })" />
          </template>
        </AeroSectionHead>
        <AeroEmptyState v-if="category === 'animations'" icon="i-pixelarticons-play" title="Animations are coming" text="This is where you’ll discover emotes and character animations when they are published.">
          <AeroButton variant="ghost" size="sm" :to="{ path: localePath('/decorations'), query: { category: 'all' } }">Explore decorations</AeroButton>
        </AeroEmptyState>
        <ul v-else-if="filtered.length" class="grid">
          <AeroDecoCard v-for="item in filtered" :key="item.id" :to="itemPath(item)" :title="item.title" :subtitle="subtitle(item)" :tint="item.channels?.[0]?.default">
            <template #image><DecorationsRender :item="item" :size="512" /></template>
            <template v-if="itemTags(item).length" #badge><AeroChip v-for="entry in itemTags(item)" :key="entry.id" :tone="DECORATION_TAG_TONE[entry.id]" size="sm">{{ entry.label }}</AeroChip></template>
          </AeroDecoCard>
        </ul>
        <AeroEmptyState v-else title="No decorations found" text="Try a different name or category.">
          <AeroButton variant="ghost" size="sm" :to="{ path: localePath('/decorations'), query: { category: 'all' } }" @click="search = ''">Clear filters</AeroButton>
        </AeroEmptyState>
      </section>
    </main>
  </AeroPage>
</template>

<style scoped>
.catalog-head { padding: 140px 0 28px; }
.head-row { display: flex; justify-content: space-between; align-items: end; gap: 24px 40px; flex-wrap: wrap; margin-bottom: 32px; }
.head-title { font-size: clamp(2.6rem, 5vw, 4.2rem); margin-bottom: 12px; }
.head-tools { display: flex; gap: 8px; align-items: center; width: min(520px, 100%); }
.search { position: relative; flex: 1; }
.search-icon { position: absolute; left: 14px; top: 50%; translate: 0 -50%; width: 18px; height: 18px; color: var(--aero-muted); }
.search .aero-input { padding-left: 42px; }
.catalog-body { display: grid; gap: 56px; padding: 40px 0 110px; }
.loading { padding: 48px 0; text-align: center; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 16px; margin: 0; padding: 0; list-style: none; }
.grid.sets { grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (max-width: 560px) {
  .catalog-head { padding-top: 104px; }
  .head-tools { flex-wrap: wrap; }
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
}
</style>
