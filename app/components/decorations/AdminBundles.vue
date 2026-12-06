<script setup lang="ts">
import { DECORATION_CATEGORIES, type Decoration, type CatalogBundle } from '~~/shared/utils/decorations'

const MAX_ITEMS = 60
const props = defineProps<{ decorations: Decoration[] }>()
const { data, refresh } = await useFetch<{ items: CatalogBundle[] }>('/api/admin/decorations/bundles')
const bundles = computed(() => data.value?.items ?? [])
const blank = () => ({ id: '', title: '', slug: '', summary: '', items: [] as string[], price: 0 })
const form = reactive(blank())
const saved = ref(JSON.stringify(blank()))
const dirty = computed(() => JSON.stringify(form) !== saved.value)
const busy = ref(false)
const problem = ref('')
const search = ref('')
const category = ref('all')

const byId = computed(() => new Map(props.decorations.map(item => [item.projectId!, item])))
const categoryOf = (item: Decoration) => DECORATION_CATEGORIES.find(entry => entry.id === item.slot)?.label ?? item.slot
const chosen = computed(() => form.items.map(id => byId.value.get(id)).filter((item): item is Decoration => !!item))
const categories = computed(() => DECORATION_CATEGORIES.filter(entry => entry.id === 'all' || props.decorations.some(item => item.slot === entry.id)).map(entry => ({ value: entry.id, label: entry.label })))
const choices = computed(() => {
  const term = search.value.trim().toLowerCase()
  return props.decorations.filter(item => (!term || item.title.toLowerCase().includes(term)) && (category.value === 'all' || item.slot === category.value))
})
const shownBundle = (bundle: CatalogBundle) => bundle.items.filter(id => byId.value.get(id)?.status === 'published').length

function load(values: ReturnType<typeof blank>, discard = false) {
  if (!discard && dirty.value && !confirm('Discard the changes to this bundle?')) return
  Object.assign(form, values); saved.value = JSON.stringify(form); problem.value = ''
}
const edit = (bundle: CatalogBundle, discard = false) => load({ id: bundle.id, title: bundle.title, slug: bundle.slug, summary: bundle.summary, items: [...bundle.items], price: (bundle.priceMinor ?? 0) / 100 }, discard)
const editing = computed(() => bundles.value.find(bundle => bundle.id === form.id))
const create = () => load(blank())
function followTitle() { if (!form.id) form.slug = form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) }
function toggle(id: string) {
  if (form.items.includes(id)) form.items = form.items.filter(entry => entry !== id)
  else if (form.items.length < MAX_ITEMS) form.items = [...form.items, id]
}
function shift<T>(list: T[], index: number, by: -1 | 1) {
  const next = [...list]
  ;[next[index], next[index + by]] = [next[index + by]!, next[index]!]
  return next
}
async function run(task: () => Promise<unknown>, fallback: string) {
  busy.value = true; problem.value = ''
  try { await task(); await refresh() }
  catch (error: any) { problem.value = error.data?.statusMessage || fallback }
  finally { busy.value = false }
}
const save = () => run(async () => {
  const { price, ...bundle } = form
  const { id } = await $fetch<{ id: string }>('/api/admin/decorations/bundles', { method: 'POST', body: { ...bundle, priceMinor: Math.round(Number(price || 0) * 100) } })
  form.id = id; saved.value = JSON.stringify(form)
}, 'The bundle could not be saved.')
function remove() {
  if (!form.id || !confirm(`Delete the bundle “${form.title}”? Its decorations stay in the catalog.`)) return
  run(async () => { await $fetch(`/api/admin/decorations/bundles/${form.id}`, { method: 'DELETE' }); Object.assign(form, blank()); saved.value = JSON.stringify(form) }, 'The bundle could not be deleted.')
}
const move = (index: number, by: -1 | 1) => run(() => $fetch('/api/admin/decorations/bundles/order', { method: 'POST', body: { ids: shift(bundles.value, index, by).map(bundle => bundle.id) } }), 'The order could not be saved.')
</script>

<template>
  <div class="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
    <UiPanel class="p-4 lg:sticky lg:top-24">
      <div class="flex items-center justify-between gap-2 px-1">
        <h2 class="font-semibold">Bundles</h2>
        <UButton size="sm" icon="i-pixelarticons-plus" label="New" :disabled="busy" @click="create" />
      </div>
      <p class="mt-1 px-1 text-xs leading-relaxed text-muted">Each bundle is a shelf in the catalog, in this order. A bundle without published decorations stays hidden.</p>
      <ol class="mt-3 grid gap-1">
        <li v-for="(bundle, index) in bundles" :key="bundle.id" class="group flex items-center gap-1 rounded-lg border" :class="form.id === bundle.id ? 'border-[#285a68] bg-[#19333c]' : 'border-transparent hover:bg-white/5'">
          <button type="button" class="flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left" :aria-current="form.id === bundle.id || undefined" @click="edit(bundle)">
            <span class="size-11 shrink-0 overflow-hidden rounded-md bg-panel"><DecorationsRender :bundle="bundle" :size="256" decorative /></span>
            <span class="min-w-0">
              <span class="block truncate text-sm font-semibold" :class="form.id === bundle.id ? 'text-[#49d3ee]' : ''">{{ bundle.title }}</span>
              <span class="mt-0.5 block text-xs text-muted">{{ bundle.items.length }} items · {{ bundle.priceMinor ? `${(bundle.priceMinor / 100).toFixed(2)} EUR` : 'not sold' }}<template v-if="!shownBundle(bundle)"> · hidden</template></span>
            </span>
          </button>
          <span class="flex shrink-0 flex-col">
            <UButton color="neutral" variant="ghost" size="xs" icon="i-pixelarticons-chevron-up" :disabled="busy || index === 0" :aria-label="`Move ${bundle.title} up`" @click="move(index, -1)" />
            <UButton color="neutral" variant="ghost" size="xs" icon="i-pixelarticons-chevron-down" :disabled="busy || index === bundles.length - 1" :aria-label="`Move ${bundle.title} down`" @click="move(index, 1)" />
          </span>
        </li>
      </ol>
      <p v-if="!bundles.length" class="mt-3 px-1 text-sm text-muted">No bundles yet.</p>
    </UiPanel>

    <UiPanel class="p-6">
      <form class="grid gap-5" @submit.prevent="save">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-lg font-semibold">{{ editing ? `Edit “${editing.title}”` : 'New bundle' }}</h2>
          <span v-if="dirty" class="text-xs text-muted">Unsaved changes</span>
        </div>
        <div class="grid gap-5 md:grid-cols-[180px_minmax(0,1fr)]">
          <figure class="grid content-start gap-1.5">
            <div class="aspect-square overflow-hidden rounded-lg bg-raised">
              <DecorationsRender v-if="editing" :bundle="editing" :size="512" decorative />
              <p v-else class="flex h-full items-center justify-center p-4 text-center text-xs text-muted">The set, worn together, shows here once it is saved.</p>
            </div>
            <figcaption v-if="editing" class="text-xs text-muted">{{ dirty ? 'Saved version. Save to update the picture.' : 'Every decoration, worn together.' }}</figcaption>
          </figure>
          <div class="grid content-start gap-4">
            <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_140px]">
              <UFormField label="Title" required><UInput v-model="form.title" maxlength="80" class="w-full" @update:model-value="followTitle" /></UFormField>
              <UFormField label="Slug" required><UInput v-model="form.slug" maxlength="64" class="w-full" /></UFormField>
              <UFormField label="Price" hint="0 = not sold"><UInput v-model="form.price" type="number" min="0" max="100" step="0.01" class="w-full"><template #trailing><span class="text-xs text-muted">EUR</span></template></UInput></UFormField>
            </div>
            <UFormField label="Summary"><UTextarea v-model="form.summary" :rows="3" maxlength="400" class="w-full" /></UFormField>
          </div>
        </div>

        <section>
          <div class="flex items-baseline justify-between gap-3">
            <h3 class="text-sm font-semibold">In this bundle</h3>
            <span class="text-xs text-muted">{{ form.items.length }} / {{ MAX_ITEMS }} · shown in this order</span>
          </div>
          <ol v-if="chosen.length" class="mt-2 grid gap-1.5">
            <li v-for="(item, index) in chosen" :key="item.projectId" class="flex items-center gap-3 rounded-lg bg-raised px-2 py-1.5">
              <span class="w-5 text-right text-xs text-dimmed">{{ index + 1 }}</span>
              <div class="size-11 shrink-0 overflow-hidden rounded-md bg-panel"><DecorationsRender :item="item" :size="256" decorative /></div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium">{{ item.title }}</p>
                <p class="truncate text-xs text-muted">{{ categoryOf(item) }}<template v-if="item.status !== 'published'"> · draft, not shown</template></p>
              </div>
              <UButton color="neutral" variant="ghost" size="xs" icon="i-pixelarticons-arrow-up" :disabled="index === 0" :aria-label="`Move ${item.title} earlier`" @click="form.items = shift(form.items, index, -1)" />
              <UButton color="neutral" variant="ghost" size="xs" icon="i-pixelarticons-arrow-down" :disabled="index === chosen.length - 1" :aria-label="`Move ${item.title} later`" @click="form.items = shift(form.items, index, 1)" />
              <UButton color="error" variant="ghost" size="xs" icon="i-pixelarticons-close" :aria-label="`Remove ${item.title} from the bundle`" @click="toggle(item.projectId!)" />
            </li>
          </ol>
          <p v-else class="mt-2 rounded-lg border border-dashed border-panel-line px-4 py-6 text-center text-sm text-muted">Click decorations below to add them.</p>
        </section>

        <section>
          <div class="flex flex-wrap items-center gap-3">
            <h3 class="mr-auto text-sm font-semibold">Add decorations</h3>
            <UInput v-model="search" type="search" size="sm" icon="i-pixelarticons-search" placeholder="Find a decoration" aria-label="Find a decoration to add" class="w-56" />
            <USelect v-model="category" :items="categories" size="sm" aria-label="Category" class="w-44" />
          </div>
          <div class="mt-3 grid max-h-[460px] grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2 overflow-y-auto rounded-lg border border-panel-line p-2">
            <button
              v-for="item in choices" :key="item.projectId" type="button"
              class="relative rounded-lg border p-1.5 text-left transition-colors"
              :class="form.items.includes(item.projectId!) ? 'border-primary bg-primary/10' : 'border-transparent hover:border-panel-line hover:bg-white/5'"
              :aria-pressed="form.items.includes(item.projectId!)"
              :disabled="!form.items.includes(item.projectId!) && form.items.length >= MAX_ITEMS"
              @click="toggle(item.projectId!)"
            >
              <div class="aspect-square overflow-hidden rounded-md bg-raised"><DecorationsRender :item="item" :size="256" decorative /></div>
              <p class="mt-1 truncate text-xs font-medium">{{ item.title }}</p>
              <p class="truncate text-[11px] text-dimmed">{{ item.status === 'published' ? categoryOf(item) : 'Draft' }}</p>
              <span v-if="form.items.includes(item.projectId!)" class="absolute right-2 top-2 flex size-5 items-center justify-center rounded-full bg-primary text-xs text-inverted"><UIcon name="i-pixelarticons-check" /></span>
            </button>
            <p v-if="!choices.length" class="col-span-full p-4 text-sm text-muted">No decorations match.</p>
          </div>
        </section>

        <p v-if="problem" class="text-sm text-red-300" role="alert">{{ problem }}</p>
        <div class="flex flex-wrap items-center gap-3 border-t border-panel-line pt-5">
          <UButton type="submit" :loading="busy" :disabled="!dirty || !form.title.trim() || !form.slug.trim() || !form.items.length" :label="form.id ? 'Save bundle' : 'Create bundle'" />
          <UButton v-if="dirty" color="neutral" variant="ghost" label="Discard changes" :disabled="busy" @click="editing ? edit(editing, true) : load(blank(), true)" />
          <UButton v-if="form.id" color="error" variant="ghost" icon="i-pixelarticons-trash" label="Delete bundle" class="ml-auto" :disabled="busy" @click="remove" />
        </div>
      </form>
    </UiPanel>
  </div>
</template>
