<script setup lang="ts">
import { DECORATION_CATEGORIES, type Decoration, type CatalogBundle } from '~~/shared/utils/decorations'

const props = defineProps<{ decorations: Decoration[] }>()
const { data, refresh } = await useFetch<{ items: CatalogBundle[] }>('/api/admin/decorations/bundles')
const bundles = computed(() => data.value?.items ?? [])
const blank = () => ({ id: '', title: '', slug: '', summary: '', items: [] as string[], price: 0 })
const form = reactive(blank())
const busy = ref(false)
const problem = ref('')
const options = computed(() => props.decorations.map(item => ({ label: item.title, value: item.projectId!, description: DECORATION_CATEGORIES.find(category => category.id === item.slot)?.label })))
const titleOf = (id: string) => props.decorations.find(item => item.projectId === id)?.title
const chosen = computed(() => form.items.map(id => ({ id, title: titleOf(id) })).filter(item => item.title))

function followTitle() { if (!form.id) form.slug = form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) }
function edit(bundle: CatalogBundle) { Object.assign(form, { ...bundle, items: [...bundle.items], price: (bundle.priceMinor ?? 0) / 100 }); problem.value = '' }
function reset() { Object.assign(form, blank()); problem.value = '' }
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
const save = () => run(async () => { const { price, ...bundle } = form; await $fetch('/api/admin/decorations/bundles', { method: 'POST', body: { ...bundle, priceMinor: Math.round(Number(price || 0) * 100) } }); reset() }, 'The bundle could not be saved.')
function remove(bundle: CatalogBundle) {
  if (!confirm(`Delete the bundle “${bundle.title}”? Its decorations stay in the catalog.`)) return
  run(async () => { await $fetch(`/api/admin/decorations/bundles/${bundle.id}`, { method: 'DELETE' }); if (form.id === bundle.id) reset() }, 'The bundle could not be deleted.')
}
const move = (index: number, by: -1 | 1) => run(() => $fetch("/api/admin/decorations/bundles/order", { method: "POST", body: { ids: shift<CatalogBundle>(bundles.value, index, by).map(bundle => bundle.id) } }), "The order could not be saved.")
</script>

<template>
  <UiPanel class="mb-8 p-6">
    <h2 class="text-lg font-semibold">Bundles</h2>
    <p class="mt-2 max-w-2xl text-sm leading-relaxed text-muted">Each bundle becomes a shelf in the catalog, in the order below. A bundle with no published decorations stays hidden.</p>

    <ol class="mt-5">
      <li v-for="(bundle, index) in bundles" :key="bundle.id" class="flex items-center justify-between gap-4 border-t border-panel-line py-3">
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold">{{ bundle.title }} <span class="font-normal text-muted">?bundle={{ bundle.slug }}</span></p>
          <p class="mt-1 text-xs text-muted">{{ bundle.items.length }} {{ bundle.items.length === 1 ? 'decoration' : 'decorations' }} · {{ bundle.priceMinor ? `${(bundle.priceMinor / 100).toFixed(2)} USD` : 'not sold' }}</p>
        </div>
        <div class="flex shrink-0 gap-1">
          <UButton color="neutral" variant="ghost" size="sm" icon="i-pixelarticons-arrow-up" :disabled="busy || index === 0" :aria-label="`Move ${bundle.title} up`" @click="move(index, -1)" />
          <UButton color="neutral" variant="ghost" size="sm" icon="i-pixelarticons-arrow-down" :disabled="busy || index === bundles.length - 1" :aria-label="`Move ${bundle.title} down`" @click="move(index, 1)" />
          <UButton color="neutral" variant="subtle" size="sm" label="Edit" :disabled="busy" @click="edit(bundle)" />
          <UButton color="error" variant="ghost" size="sm" icon="i-pixelarticons-trash" :disabled="busy" :aria-label="`Delete ${bundle.title}`" @click="remove(bundle)" />
        </div>
      </li>
    </ol>
    <p v-if="!bundles.length" class="mt-5 text-sm text-muted">No bundles yet.</p>

    <form class="mt-6 grid max-w-2xl gap-4 border-t border-panel-line pt-6" @submit.prevent="save">
      <h3 class="font-semibold">{{ form.id ? `Edit ${form.title || 'bundle'}` : 'New bundle' }}</h3>
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="Title" required><UInput v-model="form.title" maxlength="80" class="w-full" @update:model-value="followTitle" /></UFormField>
        <UFormField label="Slug" required help="Used in the catalog link."><UInput v-model="form.slug" maxlength="64" class="w-full" /></UFormField>
      </div>
      <UFormField label="Price (USD)" help="0 means the bundle is not sold; its decorations keep their own prices. Buying it grants every decoration in it.">
        <UInput v-model="form.price" type="number" min="0" max="100" step="0.01" class="w-40" />
      </UFormField>
      <UFormField label="Summary"><UTextarea v-model="form.summary" :rows="2" maxlength="400" class="w-full" /></UFormField>
      <UFormField label="Decorations" help="Shown in the order you add them.">
        <USelectMenu v-model="form.items" :items="options" value-key="value" multiple placeholder="Choose decorations" class="w-full" />
      </UFormField>
      <ol v-if="chosen.length" class="grid gap-1">
        <li v-for="(item, index) in chosen" :key="item.id" class="flex items-center justify-between gap-2 rounded-md bg-raised px-3 py-1.5 text-sm">
          <span class="truncate">{{ index + 1 }}. {{ item.title }}</span>
          <span class="flex shrink-0">
            <UButton color="neutral" variant="ghost" size="xs" icon="i-pixelarticons-arrow-up" :disabled="index === 0" :aria-label="`Move ${item.title} earlier`" @click="form.items = shift(form.items, index, -1)" />
            <UButton color="neutral" variant="ghost" size="xs" icon="i-pixelarticons-arrow-down" :disabled="index === chosen.length - 1" :aria-label="`Move ${item.title} later`" @click="form.items = shift(form.items, index, 1)" />
          </span>
        </li>
      </ol>
      <div class="flex flex-wrap gap-3">
        <UButton type="submit" :loading="busy" :disabled="!form.title.trim() || !form.slug.trim() || !form.items.length" :label="form.id ? 'Save bundle' : 'Create bundle'" />
        <UButton v-if="form.id" color="neutral" variant="ghost" label="Cancel" @click="reset" />
      </div>
      <p v-if="problem" class="text-sm text-red-300" role="alert">{{ problem }}</p>
    </form>
  </UiPanel>
</template>
