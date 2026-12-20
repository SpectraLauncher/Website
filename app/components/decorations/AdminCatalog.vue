<script setup lang="ts">
import { DECORATION_CATEGORIES, DECORATION_TAGS, type Decoration, type DecorationTag } from '~~/shared/utils/decorations'

const props = defineProps<{ decorations: Decoration[], initialStatus?: 'draft' }>()
const emit = defineEmits<{ changed: [] }>()
const localePath = useLocalePath()
const salesOpen = [true, 'true'].includes(useRuntimeConfig().public.decorationSales as boolean | string)
const search = ref('')
const status = ref<'all' | 'published' | 'draft'>(props.initialStatus ?? 'all')
const category = ref('all')
const saving = ref('')
const problem = ref('')
const previewing = ref<Decoration | null>(null)
const owning = ref<Decoration | null>(null)
const editing = ref<Decoration | null>(null)
const updating = ref<Decoration | null>(null)
const versionBusy = ref(false)
const draft = reactive({ title: '', summary: '', slug: '' })

const statuses = [{ value: 'all', label: 'Any status' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Drafts' }]
const categories = computed(() => DECORATION_CATEGORIES.filter(entry => entry.id === 'all' || props.decorations.some(item => item.slot === entry.id)).map(entry => ({ value: entry.id, label: entry.label })))
const tagItems = DECORATION_TAGS.map(tag => ({ value: tag.id, label: tag.label }))
const categoryOf = (item: Decoration) => DECORATION_CATEGORIES.find(entry => entry.id === item.slot)?.label ?? item.slot
const published = (item: Decoration) => item.status === 'published'
const shown = computed(() => {
  const term = search.value.trim().toLowerCase()
  return props.decorations.filter(item =>
    (!term || item.title.toLowerCase().includes(term) || item.slug.includes(term))
    && (status.value === 'all' || (status.value === 'published') === published(item))
    && (category.value === 'all' || item.slot === category.value))
})
const drafts = computed(() => props.decorations.filter(item => !published(item)).length)
const shownDrafts = computed(() => shown.value.filter(item => !published(item)))

async function save(item: Decoration, task: () => Promise<unknown>, fallback: string) {
  saving.value = item.projectId!; problem.value = ''
  try { await task(); emit('changed') }
  catch (error: any) { problem.value = error.data?.statusMessage || fallback }
  finally { saving.value = '' }
}
function setPrice(item: Decoration, value: string) {
  const priceMinor = Math.round(Number(value || 0) * 100)
  if (priceMinor !== item.priceMinor) save(item, () => $fetch('/api/admin/decorations/price', { method: 'POST', body: { projectId: item.projectId, priceMinor } }), `The price of ${item.title} could not be saved.`)
}
const setTags = (item: Decoration, tags: DecorationTag[]) => save(item, () => $fetch('/api/admin/decorations/tags', { method: 'POST', body: { projectId: item.projectId, tags } }), `The tags of ${item.title} could not be saved.`)
const setPublished = (item: Decoration, publish: boolean) => save(item, () => $fetch('/api/catalog/decorations/status', { method: 'POST', body: { id: item.projectId, publish } }), `${item.title} could not be ${publish ? 'published' : 'unpublished'}.`)

function startEditing(item: Decoration) {
  Object.assign(draft, { title: item.title, summary: item.summary, slug: item.slug })
  editing.value = item
}
async function saveEdit() {
  const item = editing.value!
  await save(item, () => $fetch(`/api/admin/decorations/${item.projectId}`, { method: 'PATCH', body: { ...draft } }), `${item.title} could not be saved.`)
  if (!problem.value) editing.value = null
}
const deletable = (item: Decoration) => !published(item) && !item.builtinId
function remove(item: Decoration) {
  if (!confirm(`Delete ${item.title} and its files? This cannot be undone.`)) return
  save(item, () => $fetch(`/api/admin/decorations/${item.projectId}`, { method: 'DELETE' }), `${item.title} could not be deleted.`)
}

async function publishShown() {
  const list = shownDrafts.value
  if (!list.length || !confirm(`Publish ${list.length} ${list.length === 1 ? 'draft' : 'drafts'}? Players will see them in the catalog straight away.`)) return
  saving.value = 'bulk'; problem.value = ''
  const failed: string[] = []
  for (const item of list) await $fetch('/api/catalog/decorations/status', { method: 'POST', body: { id: item.projectId, publish: true } }).catch(() => failed.push(item.title))
  if (failed.length) problem.value = `Not published: ${failed.join(', ')}.`
  saving.value = ''
  emit('changed')
}
</script>

<template>
  <UiPanel class="p-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">All decorations</h2>
        <p class="mt-1 text-sm text-muted">{{ decorations.length }} in total · {{ drafts }} {{ drafts === 1 ? 'draft' : 'drafts' }}. Drafts are visible only here until you publish them.</p>
      </div>
      <UButton v-if="shownDrafts.length" icon="i-uil-check" :loading="saving === 'bulk'" :disabled="!!saving" :label="`Publish ${shownDrafts.length} shown ${shownDrafts.length === 1 ? 'draft' : 'drafts'}`" @click="publishShown" />
    </div>
    <p v-if="!salesOpen" class="mt-3 max-w-3xl text-xs leading-relaxed text-muted">Sales are off (NUXT_PUBLIC_DECORATION_SALES), so players see every decoration as free and nothing can be bought. Prices you set here are kept for when sales open.</p>

    <div class="mt-5 flex flex-wrap gap-3">
      <UInput v-model="search" type="search" icon="i-uil-search" placeholder="Find by name or slug" aria-label="Find a decoration" class="w-full max-w-xs" />
      <USelect v-model="status" :items="statuses" aria-label="Status" class="w-40" />
      <USelect v-model="category" :items="categories" aria-label="Category" class="w-48" />
    </div>
    <p v-if="problem" class="mt-4 text-sm text-red-300" role="alert">{{ problem }}</p>

    <div class="mt-5 hidden grid-cols-[80px_minmax(0,1fr)_120px_112px_200px_120px_112px] gap-4 px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-dimmed lg:grid">
      <span /><span>Decoration</span><span>Status</span><span>Price</span><span>Tags</span><span /><span />
    </div>
    <ul>
      <li v-for="item in shown" :key="item.id" class="admin-row" :class="{ 'opacity-60': saving === item.projectId }">
        <button type="button" class="size-20 cursor-zoom-in overflow-hidden rounded-lg border border-panel-line bg-raised transition-colors hover:border-primary" :aria-label="`Preview ${item.title}`" @click="previewing = item"><DecorationsRender :item="item" :size="256" decorative /></button>
        <div class="min-w-0">
          <NuxtLink v-if="published(item)" :to="localePath(`/decorations/${item.slug}`)" class="block truncate text-sm font-semibold hover:text-primary">{{ item.title }}</NuxtLink>
          <p v-else class="truncate text-sm font-semibold">{{ item.title }}</p>
          <p class="mt-0.5 truncate text-xs text-muted">{{ categoryOf(item) }} · {{ item.slug }}<template v-if="item.builtinId"> · built in</template></p>
          <UButton size="xs" color="neutral" variant="link" icon="i-lucide-upload" label="New version" class="mt-1 px-0" :aria-label="`Upload a new version of ${item.title}`" :disabled="!!saving" @click="updating = item" />
        </div>
        <div class="admin-controls">
        <UBadge :color="published(item) ? 'success' : 'neutral'" variant="subtle" :label="published(item) ? 'Published' : 'Draft'" class="justify-self-start" />
        <UInput
          type="number" min="0" max="100" step="0.01" size="sm" class="w-28"
          :model-value="item.priceMinor / 100" :disabled="!!saving" :aria-label="`Price of ${item.title} in EUR`"
          @change="setPrice(item, ($event.target as HTMLInputElement).value)"
        ><template #trailing><span class="text-xs text-muted">EUR</span></template></UInput>
        <USelectMenu
          :model-value="item.tags ?? []" :items="tagItems" value-key="value" multiple size="sm" placeholder="No tags"
          :search-input="false" :disabled="!!saving" :aria-label="`Tags of ${item.title}`" class="w-full"
          @update:model-value="setTags(item, $event as DecorationTag[])"
        />
        <UButton
          size="sm" :color="published(item) ? 'neutral' : 'primary'" :variant="published(item) ? 'subtle' : 'solid'" class="justify-center"
          :disabled="!!saving" :label="published(item) ? 'Unpublish' : 'Publish'" @click="setPublished(item, !published(item))"
        />
        <div class="flex items-center">
          <UButton size="sm" color="neutral" variant="ghost" icon="i-uil-edit" :aria-label="`Edit ${item.title}`" title="Edit" :disabled="!!saving" @click="startEditing(item)" />
          <UButton size="sm" color="neutral" variant="ghost" icon="i-uil-users-alt" :aria-label="`Owners of ${item.title}`" title="Owners and grants" @click="owning = item" />
          <UButton
            v-if="deletable(item)" size="sm" color="error" variant="ghost" icon="i-uil-trash-alt"
            :aria-label="`Delete ${item.title}`" title="Delete a draft nobody holds" :disabled="!!saving" @click="remove(item)"
          />
        </div>
        </div>
      </li>
    </ul>
    <p v-if="!shown.length" class="mt-4 text-sm text-muted">No decorations match these filters.</p>
    <UModal :open="!!owning" :title="owning ? `Owners of ${owning.title}` : undefined" description="Purchases and grants are separate. A refund takes back only the purchase." :ui="{ content: 'max-w-2xl' }" @update:open="value => { if (!value) owning = null }">
      <template #body>
        <DecorationsAdminOwners v-if="owning" :item="owning" />
      </template>
    </UModal>
    <UModal :open="!!editing" :title="editing ? `Edit ${editing.title}` : undefined" description="The address changes only while the decoration is a draft." @update:open="value => { if (!value) editing = null }">
      <template #body>
        <form v-if="editing" class="grid gap-4" @submit.prevent="saveEdit">
          <UFormField label="Title"><UInput v-model="draft.title" maxlength="80" class="w-full" /></UFormField>
          <UFormField label="Summary"><UTextarea v-model="draft.summary" maxlength="400" :rows="3" class="w-full" /></UFormField>
          <UFormField label="Slug"><UInput v-model="draft.slug" maxlength="64" :disabled="published(editing) || !!editing.builtinId" class="w-full" /></UFormField>
          <p v-if="problem" class="text-sm text-red-300" role="alert">{{ problem }}</p>
          <UButton type="submit" :loading="!!saving" label="Save" class="justify-self-end" />
        </form>
      </template>
    </UModal>
    <UModal :open="!!previewing" :title="previewing?.title" :description="previewing ? `${categoryOf(previewing)} · ${previewing.slug}` : undefined" :ui="{ content: 'max-w-3xl' }" @update:open="value => { if (!value) previewing = null }">
      <template #body>
        <div v-if="previewing" class="grid gap-4 sm:grid-cols-2">
          <div class="aspect-square overflow-hidden rounded-lg bg-raised"><DecorationsRender :item="previewing" :size="512" /></div>
          <div class="aspect-square overflow-hidden rounded-lg bg-raised"><DecorationsRender :item="previewing" :size="512" alternate /></div>
          <p class="text-sm leading-relaxed text-muted sm:col-span-2">{{ previewing.summary }}</p>
        </div>
      </template>
    </UModal>
    <UModal :open="!!updating" :title="updating ? `New version · ${updating.title}` : undefined" description="Replace the files of an existing decoration." :dismissible="!versionBusy" :ui="{ content: 'max-w-4xl' }" @update:open="value => { if (!value && !versionBusy) updating = null }"><template #body><DecorationsVersionEditor v-if="updating" :item="updating" @busy="versionBusy = $event" @saved="updating = null; emit('changed')" /></template></UModal>
  </UiPanel>
</template>

<style scoped>
.admin-row { display: grid; grid-template-columns: 80px minmax(0, 1fr); gap: 12px 16px; align-items: center; padding: 12px 8px; border-top: 1px solid var(--color-panel-line); }
.admin-controls { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.admin-controls > :nth-child(3) { width: 200px; }
@media (min-width: 1024px) {
  .admin-row { grid-template-columns: 80px minmax(0, 1fr) 120px 112px 200px 120px 112px; }
  .admin-controls { display: contents; }
}
</style>
