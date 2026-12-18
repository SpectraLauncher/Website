<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ imported: [] }>()

const { t } = useI18n()
const localePath = useLocalePath()
const auth = useAuthClient()

interface Listing {
  account: { username: string }
  projects: Array<{ id: string, title: string, summary: string, icon: string | null, type: string | null, versions: number, owned: boolean, supported: boolean, local: string | null }>
  organizations: Array<{ id: string, name: string, icon: string | null, owned: boolean, local: string | null }>
  collections: Array<{ id: string, name: string, icon: string | null, projects: number, local: string | null }>
}
type Result = { id: string, status: string, path?: string, reason?: string }

const listing = ref<Listing | null>(null)
const loading = ref(false)
const notLinked = ref<'first' | 'again' | false>(false)
const error = ref('')
const picked = ref(new Set<string>())
const allVersions = ref(false)
const authorship = ref(false)
const busy = ref(false)
const results = ref<Result[]>([])

async function load() {
  loading.value = true
  error.value = ''
  notLinked.value = false
  try {
    listing.value = await $fetch<Listing>('/api/catalog/import/modrinth')
  }
  catch (e: any) {
    if (e?.statusCode === 409) notLinked.value = String(e?.data?.statusMessage ?? '').includes('again') ? 'again' : 'first'
    else error.value = e?.data?.statusMessage || t('auth.genericError')
  }
  finally {
    loading.value = false
  }
}

watch(open, (value) => {
  if (value && !listing.value) load()
  if (!value) results.value = []
})

const connect = () => auth.linkSocial({ provider: 'modrinth' as any, callbackURL: localePath('/dashboard/projects') })

function toggle(id: string) {
  const next = new Set(picked.value)
  if (!next.delete(id)) next.add(id)
  picked.value = next
}

const chosen = <T extends { id: string }>(items: T[] | undefined) => (items ?? []).filter(item => picked.value.has(item.id)).map(item => item.id)
const pickedProjects = computed(() => chosen(listing.value?.projects))
const canImport = computed(() => picked.value.size > 0 && (!pickedProjects.value.length || authorship.value))

// Organizations first: a project whose organization was linked a moment ago lands in it.
async function run() {
  busy.value = true
  error.value = ''
  const done: Result[] = []
  try {
    for (const [kind, ids] of [
      ['organizations', chosen(listing.value?.organizations)],
      ['projects', pickedProjects.value],
      ['collections', chosen(listing.value?.collections)],
    ] as const) {
      if (!ids.length) continue
      const res = await $fetch<{ results: Result[] }>(`/api/catalog/import/modrinth/${kind}`, {
        method: 'POST',
        body: { ids, allVersions: allVersions.value, authorship: authorship.value },
      })
      done.push(...res.results)
    }
    picked.value = new Set()
    emit('imported')
    await load()
  }
  catch (e: any) {
    error.value = e?.data?.statusMessage || t('auth.genericError')
  }
  finally {
    results.value = done
    busy.value = false
  }
}

const titleOf = (id: string) => {
  const l = listing.value
  return l?.projects.find(p => p.id === id)?.title ?? l?.organizations.find(o => o.id === id)?.name ?? l?.collections.find(c => c.id === id)?.name ?? id
}
</script>

<template>
  <UModal v-model:open="open" :title="t('create.modrinth.title')" :ui="{ content: 'max-w-2xl' }">
    <template #body>
      <div v-if="loading" class="py-10 text-center text-sm text-dimmed">{{ t('create.modrinth.loading') }}</div>

      <div v-else-if="notLinked" class="space-y-4 py-4 text-center">
        <p class="text-sm text-muted">{{ notLinked === 'again' ? t('create.modrinth.reconnectHint') : t('create.modrinth.connectHint') }}</p>
        <UButton icon="i-simple-icons-modrinth" :label="t('create.modrinth.connect')" @click="connect" />
      </div>

      <div v-else-if="listing" class="space-y-5">
        <ul v-if="results.length" class="space-y-1 rounded-xl border border-white/10 p-3 text-sm">
          <li v-for="result in results" :key="result.id" class="flex flex-wrap items-center gap-2">
            <UBadge size="sm" variant="subtle" :color="result.status === 'refused' ? 'error' : result.status === 'claimed' ? 'warning' : 'success'" :label="t(`create.modrinth.status.${result.status}`)" />
            <NuxtLink v-if="result.path" :to="localePath(result.path)" class="font-medium hover:underline">{{ titleOf(result.id) }}</NuxtLink>
            <span v-else class="font-medium">{{ titleOf(result.id) }}</span>
            <span v-if="result.reason" class="text-dimmed">— {{ result.reason }}</span>
          </li>
        </ul>

        <p class="text-sm text-muted">{{ t('create.modrinth.intro', { username: listing.account.username }) }}</p>

        <section v-if="listing.organizations.length" class="space-y-2">
          <h3 class="text-xs font-bold uppercase tracking-[0.09em] text-dimmed">{{ t('create.modrinth.organizations') }}</h3>
          <label v-for="org in listing.organizations" :key="org.id" class="flex items-center gap-3 rounded-xl border border-white/10 p-3" :class="{ 'opacity-50': org.local || !org.owned }">
            <input type="checkbox" class="size-4 accent-primary" :checked="picked.has(org.id)" :disabled="!!org.local || !org.owned" @change="toggle(org.id)">
            <CatalogThumb :src="org.icon" fallback="i-uil-users-alt" class="size-8" />
            <span class="min-w-0 flex-1 truncate font-medium">{{ org.name }}</span>
            <span class="text-xs text-dimmed">{{ org.local ? t('create.modrinth.already') : !org.owned ? t('create.modrinth.notOwner') : '' }}</span>
          </label>
        </section>

        <section class="space-y-2">
          <h3 class="text-xs font-bold uppercase tracking-[0.09em] text-dimmed">{{ t('create.modrinth.projects') }}</h3>
          <p v-if="!listing.projects.length" class="text-sm text-dimmed">{{ t('create.modrinth.none') }}</p>
          <label v-for="project in listing.projects" :key="project.id" class="flex items-center gap-3 rounded-xl border border-white/10 p-3" :class="{ 'opacity-50': project.local || !project.owned || !project.supported }">
            <input type="checkbox" class="size-4 accent-primary" :checked="picked.has(project.id)" :disabled="!!project.local || !project.owned || !project.supported" @change="toggle(project.id)">
            <CatalogThumb :src="project.icon" fallback="i-uil-package" class="size-8" />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{{ project.title }}</span>
              <span class="block truncate text-xs text-dimmed">{{ project.summary }}</span>
            </span>
            <span class="shrink-0 text-xs text-dimmed">
              {{ project.local ? t('create.modrinth.already') : !project.owned ? t('create.modrinth.notOwner') : !project.supported ? t('create.modrinth.unsupported') : t('create.modrinth.versions', { n: project.versions }) }}
            </span>
          </label>
        </section>

        <section v-if="listing.collections.length" class="space-y-2">
          <h3 class="text-xs font-bold uppercase tracking-[0.09em] text-dimmed">{{ t('create.modrinth.collections') }}</h3>
          <label v-for="collection in listing.collections" :key="collection.id" class="flex items-center gap-3 rounded-xl border border-white/10 p-3" :class="{ 'opacity-50': collection.local }">
            <input type="checkbox" class="size-4 accent-primary" :checked="picked.has(collection.id)" :disabled="!!collection.local" @change="toggle(collection.id)">
            <CatalogThumb :src="collection.icon" fallback="i-uil-folder" class="size-8" />
            <span class="min-w-0 flex-1 truncate font-medium">{{ collection.name }}</span>
            <span class="text-xs text-dimmed">{{ collection.local ? t('create.modrinth.already') : t('collections.count', { n: collection.projects }) }}</span>
          </label>
        </section>

        <div v-if="pickedProjects.length" class="space-y-3 rounded-xl border border-white/10 p-3">
          <label class="flex items-start gap-3">
            <input v-model="allVersions" type="checkbox" class="mt-0.5 size-4 shrink-0 accent-primary">
            <span class="text-sm/relaxed text-muted">{{ t('create.modrinth.allVersions') }}</span>
          </label>
          <label class="flex items-start gap-3">
            <input v-model="authorship" type="checkbox" class="mt-0.5 size-4 shrink-0 accent-primary">
            <span class="text-sm/relaxed text-muted">{{ t('create.project.authorship') }}</span>
          </label>
        </div>
      </div>

      <UAlert v-if="error" class="mt-4" color="error" variant="subtle" :description="error" />
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton variant="ghost" color="neutral" :label="t('catalog.cancel')" @click="open = false" />
        <UButton
          v-if="listing"
          color="primary"
          icon="i-uil-import"
          :disabled="!canImport"
          :loading="busy"
          :label="t('create.modrinth.submit', { n: picked.size })"
          @click="run"
        />
      </div>
    </template>
  </UModal>
</template>
