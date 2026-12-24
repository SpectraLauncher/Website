<script setup lang="ts">
import type { ModSide, ModSideRow } from '~~/shared/utils/mod-sides'

definePageMeta({ middleware: 'admin', layout: 'admin' })

const { t } = useI18n()

const { data } = await useFetch<{ mods: ModSideRow[] }>('/api/admin/mod-sides')
const mods = computed(() => data.value?.mods ?? [])

const tab = ref('modrinth')
const tabs = computed(() => [
  { value: 'modrinth', label: 'Modrinth' },
  { value: 'spectra', label: 'Spectra' },
  { value: 'list', label: t('modSides.saved'), badge: mods.value.length },
])
const source = computed(() => MOD_SIDE_SOURCES.find(name => name === tab.value))

const typed = ref('')
const query = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(typed, (text) => {
  clearTimeout(timer)
  const wanted = text.match(/\/mod\/([^/?#]+)/)?.[1] ?? text.trim()
  timer = setTimeout(() => { query.value = wanted }, 350)
})
onBeforeUnmount(() => clearTimeout(timer))

const shown = computed(() => {
  const text = query.value.toLowerCase()
  return mods.value.filter(mod => mod.id.includes(text) || mod.name.toLowerCase().includes(text))
})
const newId = computed(() => {
  const id = cleanModId(query.value)
  return id && !mods.value.some(mod => mod.id === id) ? id : null
})

const busy = ref(false)
const notice = ref<{ text: string, color: 'success' | 'error' } | null>(null)

async function change(work: () => Promise<{ mods: ModSideRow[] }>) {
  if (busy.value) return
  busy.value = true
  notice.value = null
  try { data.value = { mods: (await work()).mods } }
  catch (error) {
    notice.value = { text: t((error as { statusCode?: number }).statusCode === 422 ? 'modSides.noId' : 'modSides.failed'), color: 'error' }
  }
  finally { busy.value = false }
}

const save = (name: string, side: ModSide, body: { id: string } | { source: string, project: string }) => change(async () => {
  const answer = await $fetch<{ ids: string[], mods: ModSideRow[] }>('/api/admin/mod-sides', { method: 'POST', body: { ...body, side } })
  notice.value = { text: t('modSides.added', { name, side: t(`modSides.sides.${side}`), ids: answer.ids.join(', ') }), color: 'success' }
  return answer
})

const remove = (id: string) => change(() => $fetch<{ mods: ModSideRow[] }>(`/api/admin/mod-sides/${encodeURIComponent(id)}`, { method: 'DELETE' }))

useSeoMeta({ title: () => t('modSides.title'), robots: 'noindex' })
</script>

<template>
  <div class="min-w-0">
    <UiPageHeader :title="t('modSides.title')" :description="t('modSides.lead')" />

    <UTabs v-model="tab" :items="tabs" :content="false" variant="link" class="mb-4" />
    <UInput v-model="typed" class="mb-4 w-full max-w-xl" size="lg" icon="i-uil-search" :placeholder="t('modSides.search')" :aria-label="t('modSides.searchLabel')" />

    <div aria-live="polite">
      <UAlert v-if="notice" class="mb-4" variant="subtle" :color="notice.color" :description="notice.text" />
    </div>

    <AdminModSideCatalog
      v-if="source"
      :key="source"
      :source="source"
      :query="query"
      :mods="mods"
      :disabled="busy"
      @pick="(hit, side) => save(hit.name, side, { source: source!, project: hit.project })"
    />

    <UiPanel v-else class="overflow-hidden">
      <AdminModSideRow
        v-if="newId"
        :name="t('modSides.addId', { id: newId })"
        :about="t('modSides.addIdHint')"
        :disabled="busy"
        @pick="side => save(newId!, side, { id: newId! })"
      />
      <AdminModSideRow
        v-for="mod in shown"
        :key="mod.id"
        :name="mod.name || mod.id"
        :about="mod.id"
        :side="mod.side"
        :disabled="busy"
        @pick="side => side !== mod.side && save(mod.name || mod.id, side, { id: mod.id })"
      >
        <UButton size="sm" color="error" variant="ghost" icon="i-uil-trash-alt" :aria-label="t('modSides.remove', { name: mod.name || mod.id })" :disabled="busy" @click="remove(mod.id)" />
      </AdminModSideRow>
      <p v-if="!shown.length" class="p-12 text-center text-sm text-dimmed">{{ t(mods.length ? 'modSides.noMatch' : 'modSides.empty') }}</p>
    </UiPanel>
  </div>
</template>
