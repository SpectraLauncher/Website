<script setup lang="ts">
import { REVIEW_FILTERS, reviewFilter, reviewRows, type ReviewFilter, type ReviewRow, type ReviewSources } from '~/utils/reviewQueue'

const props = defineProps<{ compact?: boolean, only?: 'reports' | 'verification', scope?: 'decorations' }>()
const { t, locale } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const router = useRouter()
const badge = inject<Ref<number | undefined>>('workspace-queue-total')
const session = useAuthSession()
const admin = computed(() => isAdmin(session.value.data?.user as { role?: string } | undefined))
const filter = computed(() => props.only ?? reviewFilter(route.query.filter))
const pageSize = 20
const limit = ref(props.compact ? 3 : pageSize)
const loading = ref(true)
const failed = ref(false)
const sources = reactive<ReviewSources>({ reports: [], projects: [], verification: [], versions: [] })
const reportTotal = ref(0)
const projectTotal = ref(0)
const counts = computed(() => {
  const reports = reportTotal.value
  const projects = projectTotal.value + sources.versions.length
  const verification = sources.verification.length
  return { reports, projects, verification, everything: reports + projects + verification }
})
const rows = computed(() => reviewRows(sources, filter.value).slice(0, limit.value))
const icons = {
  reports: 'i-uil-exclamation-octagon', projects: 'i-uil-package',
  versions: 'i-uil-archive', verification: 'i-uil-check-circle',
}

function selectFilter(id: ReviewFilter) {
  router.replace({ query: { ...route.query, filter: id === 'everything' ? undefined : id } })
}
function title(row: ReviewRow) {
  switch (row.kind) {
    case 'reports': return row.item.target?.label ?? t('reports.gone')
    case 'verification': return row.item.subject.name || row.item.subject.slug || t('verification.title')
    case 'projects': return row.item.title
    case 'versions': return row.item.project.title + ' · ' + row.item.number
  }
}
function description(row: ReviewRow) {
  switch (row.kind) {
    case 'reports': return t('reports.title') + ' · ' + t(`reports.reasons.${row.item.reason}`)
    case 'verification': return t(`verification.kinds.${row.item.kind}`)
    case 'projects': return t(`catalog.admin.types.${row.item.type}`)
    case 'versions': return t('catalog.admin.heldVersions')
  }
}
function status(row: ReviewRow) {
  if (row.kind === 'reports' && row.item.sla.late) return 'overdue'
  if (row.kind === 'reports' && row.item.sla.soon) return 'soon'
  if (row.kind === 'projects' && row.item.flagged) return 'flagged'
  if (row.kind === 'projects' && row.item.reviewer) return 'claimed'
  return 'pending'
}
const when = (ms: number) => new Date(ms).toLocaleDateString(locale.value, { day: 'numeric', month: 'short', year: 'numeric' })

async function fetchReports(offset: number) {
  const result = await $fetch<{ reports: ReviewSources['reports'], total: number }, '/api/admin/catalog/reports'>('/api/admin/catalog/reports', {
    query: { limit: pageSize, offset, scope: props.scope },
  })
  sources.reports.splice(offset, sources.reports.length, ...result.reports)
  reportTotal.value = result.total
}

async function fetchProjects(offset: number) {
  const result = await $fetch<{ hits: ReviewSources['projects'], total: number }, '/api/admin/catalog/queue'>('/api/admin/catalog/queue', {
    query: { status: 'pending', limit: pageSize, offset },
  })
  sources.projects.splice(offset, sources.projects.length, ...result.hits)
  projectTotal.value = result.total
}

let disposed = false
onScopeDispose(() => {
  disposed = true
  if (badge && !props.only) badge.value = undefined
})

async function load(more = false) {
  loading.value = true
  failed.value = false
  const work: Promise<unknown>[] = []
  if (!more) {
    limit.value = props.compact ? 3 : pageSize
    sources.reports = []
    sources.projects = []
    sources.versions = []
    sources.verification = []
    projectTotal.value = reportTotal.value = 0
    if (!props.only || props.only === 'verification') {
      work.push($fetch<{ requests: ReviewSources['verification'] }, '/api/admin/verification'>('/api/admin/verification')
        .then(data => { sources.verification = data.requests }))
    }
    if (!props.only) {
      work.push($fetch<{ versions: ReviewSources['versions'] }, '/api/admin/catalog/versions/held'>('/api/admin/catalog/versions/held')
        .then(data => { sources.versions = data.versions }))
    }
  } else {
    limit.value += pageSize
  }
  if (props.only !== 'verification' && (!more || sources.reports.length < reportTotal.value)) {
    work.push(fetchReports(sources.reports.length))
  }
  if (!props.only && (!more || sources.projects.length < projectTotal.value)) {
    work.push(fetchProjects(sources.projects.length))
  }
  const results = await Promise.allSettled(work)
  failed.value = results.some(result => result.status === 'rejected')
  loading.value = false
  if (!disposed && badge && !props.only) badge.value = failed.value ? undefined : counts.value.everything
}
onMounted(() => load())
defineExpose({ refresh: () => { if (!loading.value && !show.value) load() } })

type Decision = Extract<ReviewRow, { kind: 'reports' | 'verification' }>
const active = ref<Decision>()
const show = ref(false)
const drafts = reactive<Record<string, string>>({})
const draftKey = computed(() => active.value ? `${active.value.kind}:${active.value.item.id}` : '')
const note = computed({
  get: () => drafts[draftKey.value] ?? '',
  set: (value: string) => { drafts[draftKey.value] = value },
})
const saving = ref(false)
const problem = ref('')
const done = ref(false)
function review(row: ReviewRow) {
  if (row.kind === 'projects' || row.kind === 'versions') {
    const project = row.kind === 'versions' ? row.item.project.id : row.item.id
    return navigateTo({ path: localePath('/admin/review'), query: { project, from: 'inbox', filter: filter.value } })
  }
  active.value = row
  problem.value = ''
  done.value = false
  show.value = true
}
type ReportItem = ReviewSources['reports'][number]
function replaceReport(next: ReportItem) {
  const index = sources.reports.findIndex(item => item.id === next.id)
  if (index >= 0) sources.reports[index] = { ...sources.reports[index]!, ...next }
  if (active.value?.kind === 'reports' && active.value.item.id === next.id) active.value = { kind: 'reports', item: { ...active.value.item, ...next } }
}
async function checkClaim() {
  const row = active.value
  if (row?.kind !== 'reports' || saving.value) return
  saving.value = true
  problem.value = ''
  try {
    const res = await $fetch<{ report: ReportItem }>(`/api/admin/catalog/reports/${row.item.id}/check`, { method: 'POST' })
    replaceReport(res.report)
  } catch { problem.value = t('workspace.updateError') } finally { saving.value = false }
}
async function transferClaim() {
  const row = active.value
  if (row?.kind !== 'reports' || !row.item.claim || saving.value) return
  saving.value = true
  problem.value = ''
  try {
    await $fetch(`/api/admin/catalog/reports/${row.item.id}/transfer`, {
      method: 'POST', body: { note: note.value, force: row.item.claim.found !== true },
    })
    delete drafts[draftKey.value]
    show.value = false
    done.value = true
    await load()
  } catch (e: any) { problem.value = e?.data?.statusMessage || t('workspace.updateError') } finally { saving.value = false }
}
async function decide(approve: boolean) {
  const row = active.value
  if (!row || saving.value) return
  saving.value = true
  problem.value = ''
  try {
    if (row.kind === 'reports') {
      await $fetch<unknown, `/api/admin/catalog/reports/${string}`>(`/api/admin/catalog/reports/${row.item.id}`, {
        method: 'PATCH', body: { status: approve ? 'resolved' : 'dismissed', note: note.value },
      })
    } else {
      await $fetch<unknown, `/api/admin/verification/${string}`>(`/api/admin/verification/${row.item.id}`, {
        method: 'POST', body: { approve, note: note.value },
      })
    }
    delete drafts[draftKey.value]
    show.value = false
    done.value = true
    if (limit.value <= pageSize) {
      await load()
    } else {
      // Keep scroll position and pagination for a moderator partway through a long list.
      if (row.kind === 'reports') {
        sources.reports = sources.reports.filter(item => item.id !== row.item.id)
        reportTotal.value--
      } else {
        sources.verification = sources.verification.filter(item => item.id !== row.item.id)
      }
      if (badge && !props.only && !failed.value) badge.value = counts.value.everything
    }
  } catch {
    problem.value = t('workspace.updateError')
  } finally { saving.value = false }
}
</script>

<template>
  <section class="workspace-panel" :aria-busy="loading">
    <div class="workspace-row">
      <div class="flex items-center gap-3">
        <h2>{{ t(compact ? 'workspace.queue' : scope === 'decorations' ? 'reports.decorationQueue' : only === 'reports' ? 'reports.queue' : 'workspace.pendingItems') }}</h2>
        <span v-if="!loading && !failed" class="workspace-count">{{ counts.everything }}</span>
      </div>
      <NuxtLink v-if="compact" class="workspace-link" :to="{ path: localePath('/admin'), query: { tab: 'queue', filter } }">{{ t('workspace.all') }} <UIcon name="i-uil-arrow-right" /></NuxtLink>
      <UButton v-else color="neutral" variant="ghost" icon="i-uil-sync" :aria-label="t('catalog.admin.refresh')" :loading="loading" @click="load()" />
    </div>
    <div v-if="!only" class="workspace-tabs mt-4">
      <button v-for="id in REVIEW_FILTERS" :key="id" type="button" :aria-pressed="filter === id" @click="selectFilter(id)">
        {{ t(`workspace.${id}`) }} <span v-if="!loading && !failed && id !== 'everything'">{{ counts[id] }}</span>
      </button>
    </div>
    <p v-if="done" class="mt-4 text-sm text-success" role="status">{{ t('workspace.done') }}</p>
    <div v-if="failed" role="alert" class="workspace-row mt-4 text-sm text-warning">
      {{ t('workspace.queueError') }}
      <UButton color="neutral" variant="subtle" :label="t('workspace.retry')" @click="load()" />
    </div>
    <div v-if="loading && !rows.length" class="grid gap-3 py-5"><USkeleton v-for="i in 3" :key="i" class="h-12 w-full" /></div>
    <p v-else-if="!rows.length && !failed" class="mt-6 mb-2 text-sm text-muted">{{ t('workspace.queueEmpty') }}</p>
    <div v-else class="mt-2">
      <button v-for="row in rows" :key="row.kind + row.item.id" type="button" class="workspace-entry group cursor-pointer" :disabled="loading" @click="review(row)">
        <span class="workspace-symbol" :class="row.kind"><UIcon :name="icons[row.kind]" class="size-5" /></span>
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold group-hover:text-primary">{{ title(row) }}</span>
          <span class="block text-sm text-muted">{{ description(row) }} · {{ when(row.item.created) }}</span>
        </span>
        <span class="status" :class="status(row)">{{ t(`workspace.${status(row)}`) }}</span>
        <UIcon name="i-uil-angle-right" class="hidden size-5 shrink-0 text-muted sm:block" />
      </button>
    </div>
    <UButton v-if="!compact && !failed && rows.length < counts[filter]" class="mt-4" color="neutral" variant="subtle" :label="t('workspace.more')" :loading="loading" @click="load(true)" />

    <USlideover v-model:open="show" :dismissible="!saving" :close="!saving" :title="active && title(active)" :description="active && description(active)">
      <template #body>
        <div v-if="active" class="grid min-w-0 grid-cols-1 gap-5 wrap-anywhere">
          <div class="text-sm text-muted">{{ when(active.item.created) }}</div>
          <template v-if="active.kind === 'reports'">
            <p>{{ active.item.reporter?.username || active.item.reporter?.name || t('notifications.someone') }} · {{ active.item.itemType }}</p>
            <NuxtLink v-if="active.item.target" :to="localePath(active.item.target.path)" target="_blank" class="workspace-link">{{ active.item.target.label }} <UIcon name="i-uil-external-link-alt" /></NuxtLink>
            <div v-if="active.item.claim" class="grid gap-2 rounded-lg border border-default p-3 text-sm">
              <a :href="active.item.claim.url" target="_blank" rel="nofollow ugc noopener noreferrer" class="workspace-link">{{ t('reports.claim.proof') }} · {{ active.item.claim.url }}</a>
              <p>{{ t('reports.claim.code') }}: <span class="font-mono">{{ active.item.claim.code }}</span></p>
              <UBadge class="w-fit" variant="subtle" :color="active.item.claim.found ? 'success' : active.item.claim.found === false ? 'error' : 'warning'" :label="t(active.item.claim.found ? 'reports.claim.statusFound' : active.item.claim.found === false ? 'reports.claim.statusMissing' : 'reports.claim.statusUnread')" />
              <div class="flex flex-wrap gap-2">
                <UButton size="sm" color="neutral" variant="subtle" icon="i-uil-sync" :loading="saving" :label="t('reports.claim.check')" @click="checkClaim" />
                <UButton v-if="admin" size="sm" :color="active.item.claim.found ? 'primary' : 'warning'" icon="i-uil-exchange" :loading="saving" :label="t(active.item.claim.found ? 'reports.claim.transfer' : 'reports.claim.transferAnyway')" @click="transferClaim" />
              </div>
              <p v-if="!admin" class="text-muted">{{ t('reports.claim.adminOnly') }}</p>
            </div>
          </template>
          <template v-else>
            <NuxtLink v-if="active.item.subject.slug" :to="localePath((active.item.kind === 'partner' ? '/u/' : '/org/') + active.item.subject.slug)" target="_blank" class="workspace-link">
              <UAvatar :src="active.item.subject.image || undefined" :alt="title(active)" /> {{ title(active) }}
            </NuxtLink>
            <a v-for="(url, name) in active.item.links" :key="name" :href="/^https?:\/\//i.test(url) ? url : undefined" target="_blank" rel="nofollow ugc noopener noreferrer" class="workspace-link">{{ name }} · {{ url }}</a>
          </template>
          <p class="whitespace-pre-wrap break-words">{{ active.item.body }}</p>
          <label class="grid gap-2 text-sm">{{ t(active.kind === 'reports' ? 'reports.note' : 'verification.notePlaceholder') }}
            <UTextarea v-model="note" :disabled="saving" :rows="4" />
          </label>
          <p v-if="active.kind === 'verification'" class="text-sm text-muted">{{ t('verification.rejectNeedsNote') }}</p>
          <p v-if="problem" role="alert" class="text-sm text-error">{{ problem }}</p>
          <div class="flex flex-wrap gap-2">
            <UButton :loading="saving" :label="t(active.kind === 'reports' ? 'reports.resolve' : 'verification.approve')" @click="decide(true)" />
            <UButton color="neutral" variant="subtle" :disabled="saving || (active.kind === 'verification' && !note.trim())" :label="t(active.kind === 'reports' ? 'reports.dismiss' : 'verification.reject')" @click="decide(false)" />
          </div>
        </div>
      </template>
    </USlideover>
  </section>
</template>

<style scoped>
.reports { color: #ffb786; }
.verification { color: #b7adff; }
.status { color: var(--ui-text-muted); font-weight: 550; font-size: .8125rem; }
.overdue { color: #ff959d; }
.soon, .flagged { color: #ffbc80; }
.claimed { color: var(--workspace-link); }
@media (max-width: 520px) {
  .workspace-entry { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 12px; }
  .workspace-symbol { grid-row: span 2; }
  .status { grid-column: 2; }
}
</style>
