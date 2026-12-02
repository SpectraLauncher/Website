<script setup lang="ts">
import { DECORATION_CATEGORIES, DECORATION_COLLECTIONS, filterDecorations } from '~~/shared/utils/decorations'

definePageMeta({ middleware: 'decorations' })
useSeoMeta({ title: 'Decorations · Spectra', description: 'Explore animated decorations, discover collections and try them on in 3D.' })
const route = useRoute()
const router = useRouter()
const localePath = useLocalePath()
const { data, status, error, refresh } = await useFetch('/api/catalog/decorations')
const queryValue = (key: string) => typeof route.query[key] === 'string' ? route.query[key] as string : ''
const search = ref(queryValue('q'))
const category = computed(() => queryValue('category') || 'featured')
const collection = computed(() => DECORATION_COLLECTIONS.find(item => item.id === queryValue('collection')))
const sort = computed(() => queryValue('sort') === 'name' ? 'name' : 'featured')
const items = computed(() => data.value?.items || [])
const filtered = computed(() => filterDecorations(items.value, { q: queryValue('q'), category: category.value === 'featured' ? 'all' : category.value, collection: queryValue('collection'), sort: sort.value }))
const isGallery = computed(() => !queryValue('q') && category.value === 'featured' && !queryValue('collection'))
const title = computed(() => queryValue('q') ? `Results for “${queryValue('q')}”` : collection.value?.title || DECORATION_CATEGORIES.find(item => item.id === category.value)?.label || 'Decorations')
const count = (id: string) => items.value.filter(item => id === 'all' || item.slot === id).length
const collectionCount = (id: string) => filterDecorations(items.value, { collection: id }).length
const categoryPath = (id: string) => ({ path: localePath('/decorations'), query: id === 'featured' ? {} : { category: id } })
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, value => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => router.replace({ query: { ...route.query, q: value.trim() || undefined } }), 200)
})
watch(() => route.query.q, () => { if (search.value !== queryValue('q')) search.value = queryValue('q') })
onBeforeUnmount(() => clearTimeout(searchTimer))
</script>

<template>
  <div class="decoration-gallery min-h-screen">
    <SiteNavbar />
    <div class="gallery-backdrop" aria-hidden="true" />
    <main class="gallery-content">
      <header class="gallery-heading">
        <div><h1>Decorations</h1><p>A little more you. Find your next look.</p></div>
        <div class="gallery-tools">
          <UInput v-model="search" type="search" icon="i-pixelarticons-search" size="sm" placeholder="Search decorations" aria-label="Search decorations" class="gallery-search" :ui="{ base: 'h-9 rounded-md bg-panel/90' }" />
          <NuxtLink :to="localePath('/dashboard/decorations')" :prefetch="false" class="spectra-action wardrobe-link"><UIcon name="i-pixelarticons-user" aria-hidden="true" /> My wardrobe</NuxtLink>
        </div>
      </header>
      <nav class="gallery-categories" aria-label="Decoration categories">
        <NuxtLink :to="categoryPath('featured')" :aria-current="isGallery ? 'page' : undefined" :class="{ selected: isGallery }"><UIcon name="i-pixelarticons-star" aria-hidden="true" />Featured</NuxtLink>
        <NuxtLink v-for="entry in DECORATION_CATEGORIES" :key="entry.id" :to="categoryPath(entry.id)" :class="{ selected: category === entry.id && !collection }" :aria-current="category === entry.id && !collection ? 'page' : undefined"><UIcon :name="entry.icon" aria-hidden="true" />{{ entry.label }}<span class="category-count">{{ count(entry.id) }}</span></NuxtLink>
        <NuxtLink :to="categoryPath('animations')" :class="{ selected: category === 'animations' }" :aria-current="category === 'animations' ? 'page' : undefined"><UIcon name="i-pixelarticons-play" aria-hidden="true" />Animations<span class="coming-soon">Soon</span></NuxtLink>
      </nav>
      <div v-if="error" class="gallery-state" role="alert"><h2>Decorations could not load</h2><p>Please try again in a moment.</p><button class="spectra-action" type="button" @click="refresh()">Try again</button></div>
      <div v-else-if="status === 'pending'" class="gallery-state" role="status">Loading decorations…</div>
      <template v-else-if="isGallery && items.length">
        <section class="gallery-featured" aria-label="Featured decorations">
          <DecorationsExhibit v-if="items[0]" :item="items[0]" featured />
          <div class="gallery-secondary"><DecorationsExhibit v-for="item in items.slice(1, 3)" :key="item.id" :item="item" /></div>
        </section>
        <section class="gallery-section" aria-labelledby="all-decorations">
          <div class="section-heading"><h2 id="all-decorations">All decorations <span>{{ items.length }}</span></h2><NuxtLink :to="categoryPath('all')" class="view-all">View all <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></NuxtLink></div>
          <div class="product-grid"><DecorationsProductCard v-for="item in items" :key="item.id" :item="item" /></div>
        </section>
        <section class="gallery-section" aria-labelledby="discover-decorations">
          <div class="section-heading"><h2 id="discover-decorations">Discover</h2><p>Find something that feels like you.</p></div>
          <div class="discovery-grid">
            <NuxtLink v-for="entry in DECORATION_COLLECTIONS" :key="entry.id" :to="{ path: localePath('/decorations'), query: { collection: entry.id } }" class="discovery-collection" :class="`collection-${entry.id}`">
              <UIcon :name="entry.icon" class="collection-icon" aria-hidden="true" /><h3>{{ entry.title }}</h3><p>{{ entry.summary }}</p><span>Explore {{ collectionCount(entry.id) }} decorations <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></span>
            </NuxtLink>
          </div>
        </section>
      </template>
      <template v-else>
        <div class="section-heading results-heading"><div><h2>{{ title }}</h2><p v-if="collection">{{ collection.summary }}</p><p v-else-if="category !== 'animations'">{{ filtered.length }} {{ filtered.length === 1 ? 'decoration' : 'decorations' }}</p></div><div v-if="filtered.length" class="sort-label"><span>Sort by</span><USelect :model-value="sort" :items="[{ label: 'Featured', value: 'featured' }, { label: 'Name: A–Z', value: 'name' }]" aria-label="Sort decorations" size="sm" @update:model-value="router.replace({ query: { ...route.query, sort: $event } })" /></div></div>
        <div v-if="category === 'animations'" class="gallery-state"><UIcon name="i-pixelarticons-play" class="size-10 text-primary" aria-hidden="true" /><h2>Animations are coming</h2><p>This is where you’ll discover emotes and character animations when they are published.</p><NuxtLink :to="categoryPath('all')" class="spectra-action">Explore decorations</NuxtLink></div>
        <div v-else-if="filtered.length" class="product-grid"><DecorationsProductCard v-for="item in filtered" :key="item.id" :item="item" /></div>
        <div v-else class="gallery-state" role="status"><h2>No decorations found</h2><p>Try a different name or category.</p><NuxtLink :to="categoryPath('all')" class="spectra-action" @click="search = ''">Clear filters</NuxtLink></div>
      </template>
    </main>
  </div>
</template>

<style scoped>
.decoration-gallery { position: relative; isolation: isolate; background: var(--color-page); color: var(--ui-text-highlighted); }
.gallery-backdrop { position: absolute; z-index: -1; inset: 0 0 auto; height: 440px; pointer-events: none; background: linear-gradient(180deg, rgb(22 24 28 / 10%), rgb(22 24 28 / 50%) 48%, var(--color-page)), url('/bg.webp') center 40% / cover; }
.gallery-content { max-width: 1320px; margin: 0 auto; padding: 112px 24px 48px; }
.gallery-heading { display: flex; justify-content: space-between; align-items: center; gap: 20px; margin-bottom: 20px; }
.gallery-heading h1 { font-size: 26px; font-weight: 600; letter-spacing: -.03em; line-height: 1.25; }
.gallery-heading p { color: var(--ui-text-muted); margin-top: 6px; font-size: 14px; }
.gallery-tools { display: flex; gap: 8px; align-items: center; }
.gallery-search { width: 256px; }
.gallery-categories { display: flex; align-items: center; gap: 4px; padding: 5px; margin-bottom: 16px; background: var(--color-panel); border: 1px solid var(--color-panel-line); border-radius: 8px; overflow-x: auto; position: sticky; top: 88px; z-index: 20; scrollbar-width: thin; }
.gallery-categories a { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 6px 10px; border: 1px solid transparent; border-radius: 6px; color: var(--ui-text-muted); white-space: nowrap; font-size: 12px; font-weight: 600; }
.gallery-categories a:hover { background: var(--color-raised); color: var(--ui-text-highlighted); }
.gallery-categories a.selected { background: #19333c; border-color: #285a68; color: #49d3ee; }
.category-count { font-size: 11px; color: var(--ui-text-dimmed); }
.coming-soon { font-size: 10px; border-radius: 4px; background: var(--color-raised); padding: 2px 4px; color: var(--ui-text-muted); }
.gallery-featured { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 12px; height: 300px; }
.gallery-secondary { display: grid; grid-template-rows: repeat(2, minmax(0, 1fr)); min-width: 0; min-height: 0; gap: 12px; }
.gallery-section { margin-top: 28px; }
.section-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; margin-bottom: 14px; }
.section-heading h2 { font-size: 18px; font-weight: 600; letter-spacing: -.02em; }
.section-heading p { color: var(--ui-text-muted); font-size: 13px; }
.section-heading h2 > span { margin-left: 6px; font-size: 12px; font-weight: 400; color: var(--ui-text-dimmed); }
.discovery-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.discovery-collection { display: flex; flex-direction: column; min-width: 0; padding: 16px; border: 1px solid #354950; border-radius: 10px; background: #1d2c32; transition: background .16s ease, border-color .16s ease; }
.discovery-collection:hover { background: #243941; border-color: #4a899c; }
.collection-stardust { background: #282337; border-color: #463d5b; }
.collection-stardust:hover { background: #332b46; border-color: #756195; }
.collection-wild-side { background: #2e2822; border-color: #514133; }
.collection-wild-side:hover { background: #3a3027; border-color: #8a6746; }
.collection-icon { width: 20px; height: 20px; margin-bottom: 12px; color: #58d1e8; }
.collection-stardust .collection-icon { color: #c4a4ef; }
.collection-wild-side .collection-icon { color: #edbe8c; }
.discovery-collection h3 { font-size: 16px; font-weight: 600; letter-spacing: -.02em; }
.discovery-collection p { margin: 6px 0 14px; color: #c0d0d5; font-size: 13px; line-height: 1.5; }
.collection-stardust p { color: #d1c5e0; }
.collection-wild-side p { color: #d8cabc; }
.discovery-collection > span:last-child { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; font-size: 12px; font-weight: 600; }
.product-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; }
.view-all { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #55d3ed; }
.results-heading { margin-top: 24px; }
.results-heading p { margin-top: 6px; }
.sort-label { display: flex; align-items: center; gap: 8px; color: var(--ui-text-muted); font-size: 12px; }
.gallery-state { padding: 48px 20px; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
.gallery-state h2 { font-size: 20px; font-weight: 600; }
.gallery-state p { color: var(--ui-text-muted); max-width: 45ch; font-size: 14px; line-height: 1.6; }
@media (max-width: 1100px) { .product-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }.gallery-featured { height: 280px; } }
@media (max-width: 820px) { .gallery-heading { flex-direction: column; align-items: stretch; }.gallery-search { flex: 1; width: auto; }.gallery-featured { grid-template-columns: 1fr 1fr; height: 240px; }.gallery-secondary { grid-template-rows: 1fr; }.gallery-secondary > :last-child { display: none; }.product-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }.discovery-grid { grid-template-columns: 1fr; }.discovery-collection { display: grid; grid-template-columns: 24px 1fr; column-gap: 12px; }.collection-icon { grid-row: 1 / 4; margin: 0; }.discovery-collection p, .discovery-collection > span:last-child { grid-column: 2; }.discovery-collection p { margin-bottom: 10px; } }
@media (max-width: 540px) { .gallery-content { padding: 92px 16px 32px; }.gallery-heading { gap: 16px; margin-bottom: 16px; }.gallery-heading h1 { font-size: 24px; }.gallery-heading p { font-size: 13px; }.gallery-categories { margin-inline: -16px; padding-inline: 16px; border-radius: 0; border-inline: 0; top: 68px; }.gallery-featured { grid-template-columns: 1fr; height: 210px; }.gallery-secondary { display: none; }.product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }.section-heading > p { display: none; }.sort-label > span { display: none; }.wardrobe-link { white-space: nowrap; }.wardrobe-link > span:first-child { display: none; } }
@media (pointer: coarse) { .gallery-categories a, .view-all, .gallery-search :deep(input) { min-height: 44px; } }
@media (prefers-reduced-motion: reduce) { .discovery-collection { transition: none; } }
</style>
