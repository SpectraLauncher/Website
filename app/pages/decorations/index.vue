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
    <main class="gallery-content">
      <header class="gallery-heading">
        <div><h1>Decorations</h1><p>A little more you. Find your next look.</p></div>
        <div class="gallery-tools">
          <label class="gallery-search"><UIcon name="i-pixelarticons-search" aria-hidden="true" /><input v-model="search" type="search" placeholder="Search decorations" aria-label="Search decorations" /></label>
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
        <section class="gallery-section" aria-labelledby="discover-decorations">
          <div class="section-heading"><h2 id="discover-decorations">Discover</h2><p>Find something that feels like you.</p></div>
          <div class="discovery-grid">
            <NuxtLink v-for="entry in DECORATION_COLLECTIONS" :key="entry.id" :to="{ path: localePath('/decorations'), query: { collection: entry.id } }" class="discovery-collection" :class="`collection-${entry.id}`">
              <UIcon :name="entry.icon" class="collection-icon" aria-hidden="true" /><h3>{{ entry.title }}</h3><p>{{ entry.summary }}</p><span>Explore {{ collectionCount(entry.id) }} decorations <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></span>
            </NuxtLink>
          </div>
        </section>
        <section class="gallery-section" aria-labelledby="all-decorations">
          <div class="section-heading"><h2 id="all-decorations">All decorations <span>{{ items.length }}</span></h2><NuxtLink :to="categoryPath('all')" class="view-all">View all <UIcon name="i-pixelarticons-arrow-right" aria-hidden="true" /></NuxtLink></div>
          <div class="product-grid"><DecorationsProductCard v-for="item in items" :key="item.id" :item="item" /></div>
        </section>
      </template>
      <template v-else>
        <div class="section-heading results-heading"><div><h2>{{ title }}</h2><p v-if="collection">{{ collection.summary }}</p><p v-else-if="category !== 'animations'">{{ filtered.length }} {{ filtered.length === 1 ? 'decoration' : 'decorations' }}</p></div><label v-if="filtered.length" class="sort-label">Sort by<select :value="sort" @change="router.replace({ query: { ...route.query, sort: ($event.target as HTMLSelectElement).value } })"><option value="featured">Featured</option><option value="name">Name: A–Z</option></select></label></div>
        <div v-if="category === 'animations'" class="gallery-state"><UIcon name="i-pixelarticons-play" class="size-10 text-primary" aria-hidden="true" /><h2>Animations are coming</h2><p>This is where you’ll discover emotes and character animations when they are published.</p><NuxtLink :to="categoryPath('all')" class="spectra-action">Explore decorations</NuxtLink></div>
        <div v-else-if="filtered.length" class="product-grid"><DecorationsProductCard v-for="item in filtered" :key="item.id" :item="item" /></div>
        <div v-else class="gallery-state" role="status"><h2>No decorations found</h2><p>Try a different name or category.</p><NuxtLink :to="categoryPath('all')" class="spectra-action" @click="search = ''">Clear filters</NuxtLink></div>
      </template>
    </main>
  </div>
</template>

<style scoped>
.decoration-gallery { background: #16181c; color: #f4f5f7; }
.gallery-content { max-width: 1680px; margin: 0 auto; padding: 136px 28px 64px; }
.gallery-heading { display: flex; justify-content: space-between; align-items: center; gap: 24px; margin-bottom: 30px; }
.gallery-heading h1 { font-size: 34px; font-weight: 600; letter-spacing: -.03em; line-height: 1.2; }
.gallery-heading p { color: #b5bdc9; margin-top: 10px; font-size: 15px; }
.gallery-tools { display: flex; gap: 12px; align-items: center; }
.gallery-search { display: flex; align-items: center; gap: 12px; width: 320px; height: 46px; background: #202328; border: 1px solid #353d46; border-radius: 8px; color: #b9c0ca; padding: 0 15px; }
.gallery-search:focus-within { outline: 2px solid #24c7e9; outline-offset: 3px; }
.gallery-search input { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; color: #f4f5f7; font-size: 14px; }.gallery-search input::placeholder { color: #b9c0ca; }
.gallery-categories { display: flex; align-items: center; gap: 5px; padding: 9px; margin-bottom: 24px; background: #1d2025; border: 1px solid #30363f; border-radius: 10px; overflow-x: auto; position: sticky; top: 112px; z-index: 20; scrollbar-width: thin; }
.gallery-categories a { display: inline-flex; align-items: center; gap: 9px; min-height: 40px; padding: 9px 13px; border: 1px solid transparent; border-radius: 7px; color: #bdc5d0; white-space: nowrap; font-size: 13px; font-weight: 600; }
.gallery-categories a:hover { background: #292f37; color: #fff; }.gallery-categories a.selected { background: #17333b; border-color: #276173; color: #35d0ed; }
.category-count { font-size: 11px; color: #a4afbe; }.coming-soon { font-size: 10px; border-radius: 4px; background: #30343c; padding: 3px 4px; color: #c1c8d2; }
.gallery-featured { display: grid; grid-template-columns: minmax(0, 1.36fr) minmax(0, 1fr); gap: 12px; grid-template-rows: minmax(0, 1fr); height: clamp(400px, 30vw, 500px); }
.gallery-secondary { display: grid; grid-template-rows: minmax(0, 1fr) minmax(0, 1.09fr); min-width: 0; min-height: 0; gap: 12px; }
.gallery-section { margin-top: 48px; }.section-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 20px; margin-bottom: 22px; }.section-heading h2 { font-size: 25px; font-weight: 600; letter-spacing: -.025em; }.section-heading p { color: #b5bdc9; font-size: 14px; }.section-heading h2 > span { margin-left: 9px; font-size: 15px; font-weight: 400; color: #aeb8c6; }
.discovery-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.discovery-collection { display: flex; flex-direction: column; min-width: 0; min-height: 225px; padding: 25px; border: 1px solid #354950; border-radius: 12px; background: #1d2c32; transition: background .16s ease, border-color .16s ease; }
.discovery-collection:hover { background: #243941; border-color: #4a899c; }.collection-stardust { background: #282337; border-color: #463d5b; }.collection-stardust:hover { background: #332b46; border-color: #756195; }.collection-wild-side { background: #2e2822; border-color: #514133; }.collection-wild-side:hover { background: #3a3027; border-color: #8a6746; }
.collection-icon { width: 28px; height: 28px; margin-bottom: 20px; color: #58d1e8; }.collection-stardust .collection-icon { color: #c4a4ef; }.collection-wild-side .collection-icon { color: #edbe8c; }
.discovery-collection h3 { font-size: 22px; font-weight: 600; letter-spacing: -.02em; }.discovery-collection p { margin: 9px 0 22px; color: #c0d0d5; font-size: 14px; line-height: 1.6; }.collection-stardust p { color: #d1c5e0; }.collection-wild-side p { color: #d8cabc; }.discovery-collection > span:last-child { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: auto; font-size: 13px; font-weight: 600; }
.product-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }.view-all { display: inline-flex; align-items: center; gap: 9px; font-size: 14px; color: #55d3ed; }.results-heading { margin-top: 32px; }.results-heading p { margin-top: 10px; }
.sort-label { display: flex; align-items: center; gap: 10px; color: #b5bdc9; font-size: 13px; }.sort-label select { min-height: 40px; padding: 8px 12px; border: 1px solid #353d46; border-radius: 7px; background: #202328; color: #e1e5eb; }
.gallery-state { padding: 80px 24px; display: flex; flex-direction: column; align-items: center; gap: 16px; text-align: center; }.gallery-state h2 { font-size: 24px; font-weight: 600; }.gallery-state p { color: #b9c0ca; max-width: 45ch; line-height: 1.7; }
@media (max-width: 1150px) { .gallery-heading { align-items: flex-start; }.gallery-tools { flex-direction: column; align-items: stretch; }.wardrobe-link { align-self: flex-end; }.gallery-featured { grid-template-columns: 1fr; grid-template-rows: auto auto; height: auto; }.gallery-featured > :first-child { height: 400px; }.gallery-secondary { grid-template-columns: 1fr 1fr; grid-template-rows: 260px; }.product-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 760px) { .gallery-heading { flex-direction: column; align-items: stretch; }.gallery-tools { flex-direction: row; }.gallery-search { flex: 1; }.wardrobe-link { font-size: 13px; padding: 10px 12px; }.discovery-grid { grid-template-columns: 1fr; }.discovery-collection { min-height: 180px; }.product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }.section-heading { align-items: flex-start; }.section-heading > p { display: none; } }
@media (max-width: 640px) { .gallery-content { padding: 112px 16px 40px; }.gallery-heading { gap: 22px; margin-bottom: 22px; }.gallery-heading h1 { font-size: 30px; }.gallery-categories { margin-left: -16px; margin-right: -16px; border-radius: 0; border-left: 0; border-right: 0; padding: 8px 16px; top: 92px; }.gallery-categories a { padding: 9px 11px; }.gallery-featured > :first-child { height: 340px; }.gallery-secondary { grid-template-columns: 1fr; grid-template-rows: repeat(2, 260px); }.gallery-section { margin-top: 36px; }.section-heading h2 { font-size: 23px; }.product-grid { gap: 12px; }.sort-label { flex-direction: column; align-items: flex-start; gap: 5px; }.wardrobe-link { white-space: nowrap; }.wardrobe-link > span:first-child { display: none; } }
@media (max-width: 430px) { .product-grid { grid-template-columns: 1fr; } }
</style>
