<script setup lang="ts">
import { QUEUE_ASSIGNMENTS, QUEUE_STATUSES, queueFilters, queueQuery, queueRequest, type QueueFilters } from '~/utils/projectQueue'

interface QueueEntry {
  id: string
  title: string
  type: string
  icon: string | null
  waiting: number
  owner: { kind: string, slug: string | null, name: string | null, image: string | null } | null
  checks: Record<ChecklistItem, boolean>
  flagged: number
  reviewer: { id: string, username: string | null, at: number } | null
}

interface HeldVersion {
  id: string
  number: string
  asks: string[]
  project: { id: string, title: string }
}

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const router = useRouter()
const session = useAuthSession()
const me = computed(() => (session.value.data?.user as { id?: string } | undefined)?.id)

const filters = computed(() => queueFilters(route.query))
const search = ref(filters.value.q)
const entries = ref<QueueEntry[]>([])
const total = ref(0)
const counts = ref<Record<string, number>>({})
const held = ref<HeldVersion[]>([])
const loading = ref(false)
const error = ref('')
const busy = ref('')

const typeItems = computed(() => [
  { value: 'all', label: t('catalog.admin.allTypes') },
  ...PROJECT_CATALOG_TYPES.map(id => ({ value: id, label: t(`catalog.admin.types.${id}`) })),
])
const assignedItems = computed(() => QUEUE_ASSIGNMENTS.map(id => ({ value: id, label: t(`catalog.case.assigned.${id}`) })))

function update(patch: Partial<QueueFilters>) {
  router.replace({ query: queueQuery({ ...filters.value, ...patch }) })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [res, waiting] = await Promise.all([
      $fetch<{ hits: QueueEntry[], total: number, counts: Record<string, number> }>(
        '/api/admin/catalog/queue', { query: queueRequest(filters.value) }),
      $fetch<{ versions: HeldVersion[] }>('/api/admin/catalog/versions/held'),
    ])
    entries.value = res.hits
    total.value = res.total
    counts.value = res.counts
    held.value = waiting.versions
  } catch { error.value = t('workspace.queueError') } finally { loading.value = false }
}

watch(filters, (next, before) => {
  if (next.q !== search.value) search.value = next.q
  if (JSON.stringify(next) !== JSON.stringify(before)) load()
})
onMounted(load)

async function claim(entry: QueueEntry) {
  busy.value = entry.id
  try {
    const mine = entry.reviewer?.id === me.value
    const res = await $fetch<{ reviewer: QueueEntry['reviewer'] }>(
      `/api/admin/catalog/projects/${entry.id}/claim`, { method: 'POST', body: { claim: !mine } })
    entry.reviewer = res.reviewer
  } catch { error.value = t('workspace.updateError') } finally { busy.value = '' }
}

const caseLink = (id: string) => ({ path: localePath('/admin/review'), query: { ...queueQuery(filters.value), project: id } })
const missingOf = (entry: QueueEntry) => REQUIRED.filter(item => !entry.checks?.[item])
const days = (ms: number) => Math.floor(ms / 86_400_000)
</script>

<template>
  <section class="workspace-panel" :aria-busy="loading">
    <div class="workspace-row mb-4">
      <div class="flex items-center gap-3">
        <h2>{{ t('catalog.admin.queue') }}</h2>
        <span v-if="!loading && !error" class="workspace-count">{{ total }}</span>
      </div>
      <UButton color="neutral" variant="ghost" icon="i-uil-sync" :aria-label="t('catalog.admin.refresh')" :loading="loading" @click="load" />
    </div>

    <form class="queue-toolbar" role="search" @submit.prevent="update({ q: search })">
      <UInput v-model="search" icon="i-uil-search" :placeholder="t('catalog.admin.searchPlaceholder')" class="min-w-0 flex-1" @blur="update({ q: search })" />
      <USelect :model-value="filters.type" :items="typeItems" :aria-label="t('catalog.case.type')" class="w-full sm:w-44" @update:model-value="update({ type: String($event) })" />
      <USelect :model-value="filters.assigned" :items="assignedItems" :aria-label="t('catalog.case.assignment')" class="w-full sm:w-48" @update:model-value="update({ assigned: $event as QueueFilters['assigned'] })" />
    </form>

    <div class="workspace-tabs mt-3">
      <button v-for="id in QUEUE_STATUSES" :key="id" type="button" :aria-pressed="filters.status === id" @click="update({ status: id })">
        {{ t(`catalog.admin.badges.${id}`) }} <span>{{ counts[id] ?? 0 }}</span>
      </button>
    </div>

    <div v-if="error" role="alert" class="workspace-row mt-4 text-sm text-warning">
      {{ error }}
      <UButton color="neutral" variant="subtle" :label="t('workspace.retry')" @click="load" />
    </div>
    <div v-if="loading && !entries.length" class="grid gap-3 py-5"><USkeleton v-for="i in 3" :key="i" class="h-12 w-full" /></div>
    <p v-else-if="!entries.length && !error" class="py-6 text-center text-sm text-dimmed">{{ t('catalog.admin.queueEmpty') }}</p>

    <ul v-else class="mt-3 space-y-2">
      <li v-for="entry in entries" :key="entry.id" class="flex flex-wrap items-center gap-3 rounded-2xl border border-raised-line bg-raised p-3">
        <img v-if="entry.icon" :src="entry.icon" alt="" class="size-9 shrink-0 rounded-lg object-cover">
        <div class="min-w-0 flex-1">
          <NuxtLink :to="caseLink(entry.id)" class="block truncate text-sm font-medium hover:text-primary">{{ entry.title }}</NuxtLink>
          <p class="truncate text-xs text-dimmed">
            {{ t(`catalog.admin.types.${entry.type}`) }}
            <template v-if="entry.owner"> · {{ entry.owner.name || entry.owner.slug }}</template>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <UBadge v-if="entry.flagged" variant="subtle" size="sm" color="error" icon="i-uil-shield" :label="t('catalog.admin.flagged', { n: entry.flagged })" />
          <UBadge v-for="item in missingOf(entry)" :key="item" variant="subtle" size="sm" color="warning" :label="t(`checklist.items.${item}.label`)" />
          <UBadge v-if="!missingOf(entry).length && !entry.flagged" variant="subtle" size="sm" color="success" icon="i-uil-check" :label="t('catalog.admin.checksPass')" />
        </div>
        <UBadge variant="subtle" size="sm" :color="days(entry.waiting) >= 7 ? 'error' : 'neutral'" :label="t('catalog.admin.waiting', { days: days(entry.waiting) })" />
        <UButton
          size="xs"
          :variant="entry.reviewer ? 'subtle' : 'ghost'"
          :color="entry.reviewer?.id === me ? 'primary' : 'neutral'"
          :loading="busy === entry.id"
          :disabled="!me"
          :icon="entry.reviewer ? 'i-uil-user' : 'i-uil-user-plus'"
          :label="entry.reviewer ? (entry.reviewer.id === me ? t('catalog.admin.mine') : (entry.reviewer.username ?? '—')) : t('catalog.admin.assignToMe')"
          @click="claim(entry)"
        />
        <UButton size="xs" variant="subtle" color="neutral" :to="caseLink(entry.id)" :label="t('catalog.admin.review')" />
      </li>
    </ul>

    <template v-if="held.length">
      <h3 class="mt-6 mb-1 text-sm font-semibold">{{ t('catalog.admin.heldVersions') }}</h3>
      <p class="mb-3 text-xs text-dimmed">{{ t('catalog.admin.heldHint') }}</p>
      <ul class="space-y-2">
        <li v-for="version in held" :key="version.id" class="flex flex-wrap items-center gap-3 rounded-2xl border border-raised-line bg-raised p-3">
          <p class="min-w-0 flex-1 truncate text-sm font-medium">
            {{ version.project.title }} <span class="font-mono text-xs text-dimmed">{{ version.number }}</span>
          </p>
          <UBadge v-for="ask in version.asks" :key="ask" variant="subtle" size="sm" color="warning" class="font-mono" :label="ask" />
          <UButton size="xs" variant="subtle" color="neutral" :to="caseLink(version.project.id)" :label="t('catalog.admin.review')" />
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.queue-toolbar { display: flex; flex-wrap: wrap; gap: 8px; }
@media (max-width: 640px) { .queue-toolbar > * { flex-basis: 100%; } }
</style>
