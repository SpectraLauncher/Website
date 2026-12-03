<script setup lang="ts">
import DecorationsCollectionCard from '../../components/decorations/CollectionCard.vue'
import { decorationPrice, DECORATION_CATEGORIES, DECORATION_TAGS, filterDecorations } from '~~/shared/utils/decorations'
import { decorationCollections, type CollectionTone } from '../../utils/decoration-collections'

definePageMeta({ middleware: 'decorations' })
useSeoMeta({ title: 'Decorations · Spectra', description: 'Explore animated decorations, discover bundles and try them on in 3D.' })
const route = useRoute()
const router = useRouter()
const localePath = useLocalePath()
const { data, status, error, refresh } = await useFetch('/api/catalog/decorations')
const checkout = usePaddleCheckout(refresh)
const queryValue = (key: string) => typeof route.query[key] === 'string' ? route.query[key] as string : ''
const search = ref(queryValue('q'))
const category = computed(() => queryValue('category') || 'featured')
const bundle = computed(() => data.value?.bundles.find(item => item.slug === queryValue('bundle')))
/** A paid bundle the viewer does not fully own yet. */
const bundleForSale = computed(() => {
  const owned = data.value?.owned ?? []
  return bundle.value?.priceMinor && checkout.available && filtered.value.some(item => !owned.includes(item.id)) ? bundle.value : null
})
const tag = computed(() => DECORATION_TAGS.find(item => item.id === queryValue('tag')))
const sort = computed(() => queryValue('sort') === 'name' ? 'name' : 'featured')
const items = computed(() => data.value?.items || [])
const collections = computed(() => decorationCollections(items.value, data.value?.bundles ?? []))
const filtered = computed(() => filterDecorations(items.value, { q: queryValue('q'), category: category.value === 'featured' ? 'all' : category.value, tag: tag.value?.id, bundle: bundle.value, sort: sort.value }))
const isGallery = computed(() => !queryValue('q') && category.value === 'featured' && !bundle.value && !tag.value)
const title = computed(() => queryValue('q') ? `Results for “${queryValue('q')}”` : bundle.value?.title || tag.value?.shelf || DECORATION_CATEGORIES.find(item => item.id === category.value)?.label || 'Decorations')
const count = (id: string) => items.value.filter(item => id === 'all' || item.slot === id).length
const categoryPath = (id: string) => ({ path: localePath('/decorations'), query: id === 'featured' ? {} : { category: id } })
const tagTones: Record<string, CollectionTone> = { new: 'cyan', popular: 'amber', seasonal: 'green', limited: 'rose' }
const categoryTones: Record<string, CollectionTone> = { head: 'amber', back: 'violet', arms: 'cyan', tail: 'amber', companion: 'cyan', particles: 'violet', aura: 'amber', cape: 'rose', cloak: 'cyan', pet: 'green' }
const shelves = computed(() => [
  ...DECORATION_TAGS.map(entry => ({ key: `tag-${entry.id}`, title: entry.shelf, summary: '', tone: tagTones[entry.id], items: filterDecorations(items.value, { tag: entry.id }), to: { path: localePath('/decorations'), query: { tag: entry.id } } })),
  ...collections.value.map(entry => ({ key: `bundle-${entry.bundle.id}`, title: entry.bundle.title, summary: entry.bundle.summary, tone: entry.tone, items: entry.items, to: { path: localePath('/decorations'), query: { bundle: entry.bundle.slug } } })),
  ...DECORATION_CATEGORIES.filter(entry => entry.id !== 'all').map(entry => ({ key: entry.id, title: entry.label, summary: '', tone: categoryTones[entry.id], items: filterDecorations(items.value, { category: entry.id }), to: categoryPath(entry.id) })),
].filter(shelf => shelf.items.length))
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
        <NuxtLink v-for="entry in DECORATION_CATEGORIES" :key="entry.id" :to="categoryPath(entry.id)" :class="{ selected: category === entry.id && !bundle && !tag }" :aria-current="category === entry.id && !bundle && !tag ? 'page' : undefined"><UIcon :name="entry.icon" aria-hidden="true" />{{ entry.label }}<span class="category-count">{{ count(entry.id) }}</span></NuxtLink>
        <NuxtLink :to="categoryPath('animations')" :class="{ selected: category === 'animations' }" :aria-current="category === 'animations' ? 'page' : undefined"><UIcon name="i-pixelarticons-play" aria-hidden="true" />Animations<span class="coming-soon">Soon</span></NuxtLink>
      </nav>
      <div v-if="error" class="gallery-state" role="alert"><h2>Decorations could not load</h2><p>Please try again in a moment.</p><button class="spectra-action" type="button" @click="refresh()">Try again</button></div>
      <div v-else-if="status === 'pending'" class="gallery-state" role="status">Loading decorations…</div>
      <template v-else-if="isGallery && items.length">
        <section v-if="collections.length" class="gallery-featured" aria-label="Featured collections">
          <DecorationsCollectionCard v-for="collection in collections.slice(0, 3)" :key="collection.bundle.id" :collection="collection" />
        </section>
        <template v-for="(shelf, index) in shelves" :key="shelf.key">
          <DecorationsShelf :title="shelf.title" :summary="shelf.summary" :items="shelf.items" :to="shelf.to" :tone="shelf.tone" />
          <DecorationsCollectionCard v-if="index === 1 && collections[3]" :collection="collections[3]" banner />
          <DecorationsCollectionCard v-if="index === 5 && collections[4]" :collection="collections[4]" banner />
        </template>
      </template>
      <template v-else>
        <div class="section-heading results-heading"><div><h2>{{ title }}</h2><p v-if="bundle?.summary">{{ bundle.summary }}</p><button v-if="bundleForSale" type="button" class="spectra-action bundle-buy" :disabled="!!checkout.busy.value" @click="checkout.buy('bundle', bundleForSale.id)">{{ checkout.busy.value ? 'Opening checkout…' : `Buy the bundle for ${decorationPrice({ priceMinor: bundleForSale.priceMinor!, currency: 'USD' })}` }}</button><p v-if="checkout.problem.value" class="text-sm text-red-300" role="alert">{{ checkout.problem.value }}</p><p v-else-if="category !== 'animations'">{{ filtered.length }} {{ filtered.length === 1 ? 'decoration' : 'decorations' }}</p></div><div v-if="filtered.length" class="sort-label"><span>Sort by</span><USelect :model-value="sort" :items="[{ label: 'Featured', value: 'featured' }, { label: 'Name: A–Z', value: 'name' }]" aria-label="Sort decorations" size="sm" @update:model-value="router.replace({ query: { ...route.query, sort: $event } })" /></div></div>
        <div v-if="category === 'animations'" class="gallery-state"><UIcon name="i-pixelarticons-play" class="size-10 text-primary" aria-hidden="true" /><h2>Animations are coming</h2><p>This is where you’ll discover emotes and character animations when they are published.</p><NuxtLink :to="categoryPath('all')" class="spectra-action">Explore decorations</NuxtLink></div>
        <div v-else-if="filtered.length" class="product-grid"><DecorationsProductCard v-for="item in filtered" :key="item.id" :item="item" /></div>
        <div v-else class="gallery-state" role="status"><h2>No decorations found</h2><p>Try a different name or category.</p><NuxtLink :to="categoryPath('all')" class="spectra-action" @click="search = ''">Clear filters</NuxtLink></div>
      </template>
    </main>
  </div>
</template>

<style scoped>
.bundle-buy { margin-top: 12px; background: #1c6577; border-color: #318ba0; }
.decoration-gallery { --catalog-green: #b7efc5; --catalog-violet: #dac3ff; --catalog-cyan: #9ceaf5; --catalog-amber: #f3d09b; --catalog-rose: #fac0cd; position: relative; isolation: isolate; background: var(--color-page); color: var(--ui-text-highlighted); }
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
.gallery-featured { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: stretch; gap: 12px; padding: 4px; margin: -4px; }
.section-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; margin-bottom: 14px; }
.section-heading h2 { font-size: 18px; font-weight: 600; letter-spacing: -.02em; }
.section-heading p { color: var(--ui-text-muted); font-size: 13px; }
.section-heading h2 > span { margin-left: 6px; font-size: 12px; font-weight: 400; color: var(--ui-text-dimmed); }
.product-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; }
.results-heading { margin-top: 24px; }
.results-heading p { margin-top: 6px; }
.sort-label { display: flex; align-items: center; gap: 8px; color: var(--ui-text-muted); font-size: 12px; }
.gallery-state { padding: 48px 20px; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
.gallery-state h2 { font-size: 20px; font-weight: 600; }
.gallery-state p { color: var(--ui-text-muted); max-width: 45ch; font-size: 14px; line-height: 1.6; }
@media (max-width: 1100px) { .product-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }.gallery-featured { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: calc((100% - 24px) / 2.15); overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: thin; overscroll-behavior-x: contain; } }
@media (max-width: 820px) { .gallery-heading { flex-direction: column; align-items: stretch; }.gallery-search { flex: 1; width: auto; }.gallery-featured { grid-auto-columns: min(86%, 360px); }.product-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }}
@media (max-width: 540px) { .gallery-content { padding: 92px 16px 32px; }.gallery-heading { gap: 16px; margin-bottom: 16px; }.gallery-heading h1 { font-size: 24px; }.gallery-heading p { font-size: 13px; }.gallery-categories { margin-inline: -16px; padding-inline: 16px; border-radius: 0; border-inline: 0; top: 68px; }.product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }.section-heading > p { display: none; }.sort-label > span { display: none; }.wardrobe-link { white-space: nowrap; }.wardrobe-link > span:first-child { display: none; } }
@media (pointer: coarse) { .gallery-categories a, .gallery-search :deep(input) { min-height: 44px; } }
</style>
