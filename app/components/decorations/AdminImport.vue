<script setup lang="ts">
import { DECORATION_CATEGORIES } from '~~/shared/utils/decorations'

const props = defineProps<{ existing: string[] }>()
const emit = defineEmits<{ changed: [] }>()
interface Row { name: string, title: string, summary: string, slug: string, slot: string, unfinished: boolean, include: boolean, bundle: Record<string, unknown>, state: 'waiting' | 'saving' | 'done' | 'error', message?: string }
const rows = ref<Row[]>([])
const authorship = ref(false)
const busy = ref(false)
const problem = ref('')
const taken = computed(() => new Set(props.existing))
const chosen = computed(() => rows.value.filter(row => row.include && row.state !== 'done' && !taken.value.has(row.slug)))
const categoryOf = (slot: string) => DECORATION_CATEGORIES.find(entry => entry.id === slot)?.label ?? slot

async function selectFiles(event: Event) {
  const files = [...((event.target as HTMLInputElement).files || [])]
  problem.value = ''
  const manifest = files.find(file => file.name === 'manifest.json')
  const notes = new Map<string, { title?: string, summary?: string, draft?: boolean }>()
  if (manifest) try { for (const model of JSON.parse(await manifest.text()).models ?? []) notes.set(model.id, model) } catch { problem.value = 'manifest.json could not be read; names come from the file names instead.' }
  const next: Row[] = [], broken: string[] = []
  for (const file of files.filter(entry => entry.name.endsWith('.spectra-cosmetic'))) {
    const id = file.name.replace(/\.spectra-cosmetic$/, '')
    try {
      const bundle = JSON.parse(await file.text())
      if (bundle?.format !== 1 || typeof bundle.slot !== 'string' || !bundle.files || typeof bundle.files !== 'object') throw new Error()
      const note = notes.get(id)
      const words = id.replace(/^original_/, '').replace(/_/g, ' ')
      const title = note?.title || words.charAt(0).toUpperCase() + words.slice(1)
      const slug = words.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64)
      next.push({ name: file.name, title, summary: note?.summary || `${title}, a Spectra decoration.`, slug, slot: bundle.slot, unfinished: note?.draft === true, include: note?.draft !== true && !taken.value.has(slug), bundle, state: 'waiting' })
    } catch { broken.push(file.name) }
  }
  rows.value = next.sort((a, b) => a.title.localeCompare(b.title))
  if (broken.length) problem.value = `Not a decoration file: ${broken.join(', ')}.`
}

async function upload() {
  busy.value = true; problem.value = ''
  for (const row of chosen.value) {
    row.state = 'saving'; row.message = undefined
    try {
      await $fetch('/api/catalog/decorations/publish', { method: 'POST', body: { title: row.title, slug: row.slug, summary: row.summary, slot: row.slot, authorship: true, publish: false, bundle: row.bundle } })
      row.state = 'done'
    } catch (error: any) { row.state = 'error'; row.message = error.data?.statusMessage || 'Upload failed' }
  }
  busy.value = false
  emit('changed')
}
</script>

<template>
  <UiPanel class="p-6">
    <h2 class="text-lg font-semibold">Import decoration files</h2>
    <p class="mt-2 max-w-3xl text-sm leading-relaxed text-muted">Choose any number of <code>.spectra-cosmetic</code> files. Add the collection's <code>manifest.json</code> to take names and descriptions from it. Everything is saved as a draft: check it in the Decorations tab, then publish.</p>
    <label class="import-files mt-5">
      <input type="file" multiple accept=".spectra-cosmetic,.json" class="sr-only" :disabled="busy" aria-label="Choose decoration files" @change="selectFiles" />
      <span>Choose files</span><span>{{ rows.length ? `${rows.length} decorations read` : 'No files chosen' }}</span>
    </label>
    <p v-if="problem" class="mt-4 text-sm text-red-300" role="alert">{{ problem }}</p>

    <template v-if="rows.length">
      <ul class="mt-5 max-h-[60vh] overflow-y-auto">
        <li v-for="row in rows" :key="row.name" class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-panel-line py-2.5">
          <UCheckbox v-model="row.include" :disabled="busy || row.state === 'done'" :aria-label="`Import ${row.title}`" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold">{{ row.title }}</p>
            <p class="mt-0.5 truncate text-xs text-muted">{{ categoryOf(row.slot) }} · {{ row.name }}</p>
          </div>
          <UInput v-model="row.slug" size="xs" maxlength="64" class="w-44" :disabled="busy || row.state === 'done'" :aria-label="`Slug of ${row.title}`" />
          <span class="w-40 text-xs" :class="row.state === 'error' || (row.include && taken.has(row.slug) && row.state !== 'done') ? 'text-red-300' : 'text-muted'">
            <template v-if="row.state === 'done'">Saved as draft</template>
            <template v-else-if="row.state === 'saving'">Uploading…</template>
            <template v-else-if="row.state === 'error'">{{ row.message }}</template>
            <template v-else-if="taken.has(row.slug)">Slug already used</template>
            <template v-else-if="row.unfinished">Marked unfinished</template>
          </span>
        </li>
      </ul>
      <UCheckbox v-model="authorship" class="mt-5" :disabled="busy" label="I created these files or have permission to publish them on Spectra." />
      <UButton class="mt-4" icon="i-pixelarticons-upload" :loading="busy" :disabled="!chosen.length || !authorship" :label="`Save ${chosen.length} as ${chosen.length === 1 ? 'draft' : 'drafts'}`" @click="upload" />
    </template>
  </UiPanel>
</template>

<style scoped>
.import-files { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; cursor: pointer; font-size: 13px; }
.import-files > span:first-of-type { padding: 9px 12px; border: 1px solid var(--color-raised-line); border-radius: 6px; background: var(--color-raised); color: var(--ui-text-highlighted); }
.import-files > span:last-of-type { color: var(--ui-text-muted); font-size: 12px; }
.import-files:focus-within { outline: 2px solid #25c8ec; outline-offset: 4px; border-radius: 6px; }
</style>
