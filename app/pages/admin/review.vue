<script setup lang="ts">
import { reviewBackLink, useReviewNotes } from '~/utils/projectQueue'

definePageMeta({ middleware: 'admin', layout: 'admin' })

interface CaseFile {
  id: string
  filename: string
  size: number
  hashes: { sha1: string, sha512: string }
  primary: boolean
  url: string | null
}

interface CaseVersion {
  id: string
  number: string
  channel: string
  gameVersions: string[]
  loaders: string[]
  created: number
  meta: Record<string, unknown>
  held?: boolean
  scanning?: boolean
  files: CaseFile[]
}

interface CaseProject {
  id: string
  slug: string
  type: string
  path: string
  title: string
  summary: string
  description: string
  status: string
  requestedStatus: string | null
  icon: string | null
  categories: string[]
  gameVersions: string[]
  loaders: string[]
  license: string | null
  licenseUrl: string | null
  links: Record<string, string>
  disclosures: Record<string, unknown> | null
  created: number
  owner: { kind: string, slug: string | null, name: string | null, image: string | null } | null
  versions: CaseVersion[]
}

interface ScanFinding {
  code: string
  severity: string
  detail: string
  sourceUrl?: string
  key: string
  carries: boolean
  canDecideGlobally: boolean
  decision: 'safe' | 'unsafe' | null
  decidedGlobally: boolean
}

interface Scan {
  verdict: string | null
  findings: ScanFinding[]
}

interface CaseData {
  project: CaseProject
  gallery: unknown[]
  scans: Record<string, Scan>
  server: PublicServer | null
  reviewer: { id: string, username: string | null } | null
}

const { t, locale } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const session = useAuthSession()
const me = computed(() => (session.value.data?.user as { id?: string } | undefined)?.id)

const id = computed(() => {
  const value = route.query.project
  return typeof value === 'string' && /^[\w-]+$/.test(value) ? value : ''
})
const back = computed(() => {
  const link = reviewBackLink(route.query)
  return { ...link, path: localePath(link.path) }
})

const data = ref<CaseData | null>(null)
const asks = ref<Record<string, string[]>>({})
const loading = ref(true)
const error = ref('')
const busy = ref('')
const addonReview = ref<string[]>([])
const heldReview = ref<Record<string, string[]>>({})
const notes = useReviewNotes()
const note = computed({
  get: () => notes.value[id.value] ?? '',
  set: (value: string) => { notes.value[id.value] = value },
})
const heldNote = (versionId: string) => notes.value[`${id.value}:${versionId}`] ?? ''
const setHeldNote = (versionId: string, value: string) => { notes.value[`${id.value}:${versionId}`] = value }

async function load() {
  if (!id.value) {
    error.value = t('catalog.case.missing')
    loading.value = false
    return
  }
  loading.value = true
  error.value = ''
  try {
    const [res, waiting] = await Promise.all([
      $fetch<CaseData>(`/api/admin/catalog/projects/${id.value}`),
      $fetch<{ versions: Array<{ id: string, asks: string[] }> }>('/api/admin/catalog/versions/held'),
    ])
    data.value = res
    asks.value = Object.fromEntries(waiting.versions.map(v => [v.id, v.asks]))
  } catch { error.value = t('catalog.case.missing') } finally { loading.value = false }
}
onMounted(load)

const project = computed(() => data.value?.project ?? null)
const checks = computed(() => project.value && checklistState({ ...project.value, versions: project.value.versions, gallery: data.value?.gallery }))
const focus = computed(() => project.value && isPublicationType(project.value.type) ? PUBLICATION_TYPES[project.value.type].review : [])
const firstVersion = computed(() => project.value?.versions.find(v => !v.held) ?? project.value?.versions[0] ?? null)
const decidable = computed(() => !!project.value && !['published', 'unlisted', 'archived'].includes(project.value.status))
const ownerLink = computed(() => {
  const owner = project.value?.owner
  if (!owner?.slug) return null
  return localePath((owner.kind === 'organization' ? '/org/' : '/u/') + owner.slug)
})

function scanOf(file: CaseFile) {
  const scan = data.value?.scans[file.id]
  if (!scan?.verdict) return { color: 'warning' as const, label: t('catalog.case.scan.pending'), findings: [] }
  if (scan.verdict === 'clean') return { color: 'success' as const, label: t('catalog.case.scan.clean'), findings: scan.findings.filter(f => f.decision) }
  return { color: 'error' as const, label: t('catalog.case.scan.flagged', { verdict: scan.verdict }), findings: scan.findings }
}

async function decideFinding(finding: ScanFinding, verdict: 'safe' | 'unsafe' | null, scope: 'project' | 'global' = 'project') {
  if (!data.value) return
  busy.value = `finding:${finding.key}`
  try {
    const res = await $fetch<{ scans: CaseData['scans'] }>('/api/admin/catalog/scans/verdicts', {
      method: 'POST', body: { projectId: data.value.project.id, key: finding.key, verdict, scope },
    })
    data.value.scans = res.scans
  } catch { error.value = t('workspace.updateError') } finally { busy.value = '' }
}

async function claim() {
  if (!data.value) return
  busy.value = 'claim'
  try {
    const res = await $fetch<{ reviewer: CaseData['reviewer'] }>(
      `/api/admin/catalog/projects/${id.value}/claim`, { method: 'POST', body: { claim: data.value.reviewer?.id !== me.value } })
    data.value.reviewer = res.reviewer
  } catch { error.value = t('workspace.updateError') } finally { busy.value = '' }
}

async function moderate(decision: 'approve' | 'reject' | 'remove') {
  busy.value = decision
  error.value = ''
  try {
    await $fetch(`/api/admin/catalog/projects/${id.value}/moderate`, {
      method: 'POST', body: { decision, body: note.value, review: addonReview.value },
    })
    delete notes.value[id.value]
    await navigateTo(back.value)
  } catch (e: any) { error.value = e?.data?.statusMessage || t('workspace.updateError') } finally { busy.value = '' }
}

async function reviewVersion(version: CaseVersion, decision: 'approve' | 'reject') {
  busy.value = `${decision}:${version.id}`
  error.value = ''
  try {
    await $fetch(`/api/admin/catalog/versions/${version.id}/review`, {
      method: 'POST', body: { decision, review: heldReview.value[version.id] ?? [], body: heldNote(version.id) },
    })
    delete notes.value[`${id.value}:${version.id}`]
    await load()
  } catch (e: any) { error.value = e?.data?.statusMessage || t('workspace.updateError') } finally { busy.value = '' }
}

const when = (ms: number) => new Date(ms).toLocaleDateString(locale.value, { day: 'numeric', month: 'short', year: 'numeric' })
const size = (bytes: number) => bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} kB`

useSeoMeta({ title: () => project.value?.title ?? t('catalog.admin.review'), robots: 'noindex' })
</script>

<template>
  <div class="min-w-0">
    <div class="workspace-row mb-4">
      <NuxtLink class="workspace-link" :to="back"><UIcon name="i-uil-arrow-left" />{{ t('workspace.goBack') }}</NuxtLink>
      <div v-if="project" class="flex flex-wrap gap-2">
        <UButton
          size="sm"
          color="neutral"
          :variant="data?.reviewer ? 'subtle' : 'ghost'"
          :loading="busy === 'claim'"
          :icon="data?.reviewer ? 'i-uil-user' : 'i-uil-user-plus'"
          :label="data?.reviewer ? (data.reviewer.id === me ? t('catalog.admin.mine') : (data.reviewer.username ?? '—')) : t('catalog.admin.assignToMe')"
          @click="claim"
        />
        <UButton size="sm" color="neutral" variant="subtle" icon="i-uil-pen" :to="{ path: localePath('/admin/catalog'), query: { project: project.id } }" :label="t('catalog.case.edit')" />
      </div>
    </div>

    <UAlert v-if="error" color="error" variant="subtle" class="mb-4 rounded-2xl" icon="i-uil-exclamation-triangle" :description="error" />
    <div v-if="loading" class="grid gap-3"><USkeleton v-for="i in 4" :key="i" class="h-24 w-full" /></div>

    <div v-else-if="project" class="grid gap-4">
      <section class="workspace-panel" data-step="project">
        <h2 class="mb-4">{{ t('catalog.case.project') }}</h2>
        <div class="flex flex-wrap items-start gap-4">
          <img v-if="project.icon" :src="project.icon" alt="" class="size-16 shrink-0 rounded-xl object-cover">
          <div class="min-w-0 flex-1">
            <NuxtLink :to="localePath(project.path)" target="_blank" class="text-lg font-semibold hover:text-primary">{{ project.title }}</NuxtLink>
            <p class="text-sm text-muted">{{ project.summary }}</p>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <UBadge variant="subtle" color="neutral" :label="t(`catalog.admin.types.${project.type}`)" />
              <UBadge variant="subtle" color="warning" :label="t(`catalog.admin.badges.${project.status}`)" />
              <UBadge v-if="project.requestedStatus" variant="subtle" color="neutral" :label="t('catalog.case.requested', { status: t(`catalog.admin.badges.${project.requestedStatus}`) })" />
              <UBadge v-if="project.license" variant="subtle" color="neutral" class="font-mono" :label="project.license" />
            </div>
          </div>
        </div>
        <dl class="case-facts mt-4">
          <dt>{{ t('catalog.case.author') }}</dt>
          <dd>
            <NuxtLink v-if="ownerLink" :to="ownerLink" target="_blank" class="workspace-link">
              <UAvatar :src="project.owner?.image || undefined" :alt="project.owner?.name ?? ''" size="xs" />{{ project.owner?.name || project.owner?.slug }}
            </NuxtLink>
            <span v-else>—</span>
          </dd>
          <dt>{{ t('catalog.case.created') }}</dt>
          <dd>{{ when(project.created) }}</dd>
          <dt>{{ t('catalog.case.compatibility') }}</dt>
          <dd>{{ [...project.loaders, ...project.gameVersions].join(', ') || '—' }}</dd>
          <template v-for="(url, kind) in project.links" :key="kind">
            <template v-if="url">
              <dt>{{ kind }}</dt>
              <dd><a :href="/^https?:\/\//i.test(url) ? url : undefined" target="_blank" rel="nofollow ugc noopener noreferrer" class="workspace-link break-all">{{ url }}</a></dd>
            </template>
          </template>
        </dl>
      </section>

      <ProjectServerFacts v-if="data?.server" :server="data.server" :game-versions="project.gameVersions" />

      <section class="workspace-panel" data-step="checklist">
        <h2 class="mb-4">{{ t('catalog.case.checklist') }}</h2>
        <ul class="grid gap-2 sm:grid-cols-2">
          <li v-for="item in checklistItems(project.type)" :key="item" class="flex items-center gap-2 text-sm">
            <UIcon :name="checks?.[item] ? 'i-uil-check-circle' : 'i-uil-times-circle'" :class="checks?.[item] ? 'text-success' : REQUIRED.includes(item) ? 'text-error' : 'text-warning'" class="size-5 shrink-0" />
            {{ t(`checklist.items.${item}`) }}
            <span v-if="REQUIRED.includes(item)" class="text-xs text-dimmed">{{ t('checklist.required') }}</span>
          </li>
        </ul>
        <template v-if="focus.length">
          <h3 class="mt-4 mb-2 text-sm font-semibold">{{ t('catalog.case.focusTitle') }}</h3>
          <ul class="list-disc pl-5 text-sm text-muted">
            <li v-for="item in focus" :key="item">{{ t(`catalog.case.focus.${item}`) }}</li>
          </ul>
        </template>
      </section>

      <section class="workspace-panel" data-step="versions">
        <h2 class="mb-4">{{ t('catalog.case.versions') }}</h2>
        <AdminAddonReview v-if="project.type === 'addon' && decidable" v-model="addonReview" :version="firstVersion" class="mb-4" />
        <p v-if="!project.versions.length" class="text-sm text-dimmed">{{ t('catalog.case.noVersions') }}</p>
        <div v-for="version in project.versions" :key="version.id" class="mb-3 rounded-2xl border p-3" :class="version.held ? 'border-warning/40' : 'border-raised-line'">
          <p class="text-sm font-medium">
            <span class="font-mono">{{ version.number }}</span>
            <span class="text-dimmed"> · {{ version.channel }} · {{ [...version.loaders, ...version.gameVersions].join(', ') }}</span>
            <UBadge v-for="problem in compatibilityProblems(project.type, version)" :key="problem" variant="subtle" size="sm" color="warning" class="ml-1" :label="t(`catalog.case.problems.${problem}`)" />
          </p>
          <ul class="mt-2 space-y-1.5">
            <li v-for="file in version.files" :key="file.id" class="text-sm">
              <div class="flex flex-wrap items-center gap-2">
                <UIcon name="i-uil-file" class="size-4 text-muted" />
                <span class="min-w-0 truncate">{{ file.filename }}</span>
                <span class="text-xs text-dimmed">{{ size(file.size) }} · {{ file.hashes.sha1.slice(0, 12) }}</span>
                <UBadge variant="subtle" size="sm" :color="scanOf(file).color" :label="scanOf(file).label" />
              </div>
              <ul v-if="scanOf(file).findings.length" class="mt-1 ml-6 list-disc text-xs text-muted">
                <li v-for="(finding, i) in scanOf(file).findings" :key="i">
                  <span class="font-mono">{{ finding.code }}</span> — {{ finding.detail }}
                  <a v-if="finding.sourceUrl" :href="finding.sourceUrl" target="_blank" rel="noopener noreferrer" class="ml-1 underline">ModGrade</a>
                  <span v-if="finding.carries" class="ml-1 inline-flex items-center gap-1 align-middle" :title="t('catalog.case.scan.decisionHint')">
                    <UBadge v-if="finding.decision" variant="subtle" size="sm" :color="finding.decision === 'safe' ? 'success' : 'error'" :label="t(`catalog.case.scan.decision.${finding.decision}${finding.decidedGlobally ? 'Global' : ''}`)" />
                    <template v-if="!finding.decision">
                      <UButton size="xs" variant="ghost" color="success" :loading="busy === `finding:${finding.key}`" :label="t('catalog.case.scan.markSafe')" @click="decideFinding(finding, 'safe')" />
                      <UButton v-if="finding.canDecideGlobally" size="xs" variant="ghost" color="success" :loading="busy === `finding:${finding.key}`" :label="t('catalog.case.scan.markSafeGlobal')" @click="decideFinding(finding, 'safe', 'global')" />
                      <UButton size="xs" variant="ghost" color="error" :loading="busy === `finding:${finding.key}`" :label="t('catalog.case.scan.markUnsafe')" @click="decideFinding(finding, 'unsafe', finding.canDecideGlobally ? 'global' : 'project')" />
                    </template>
                    <UButton v-else size="xs" variant="ghost" color="neutral" :loading="busy === `finding:${finding.key}`" :label="t('catalog.case.scan.undecide')" @click="decideFinding(finding, null)" />
                  </span>
                </li>
              </ul>
            </li>
          </ul>
          <p v-if="version.scanning" class="mt-3 text-sm text-muted">{{ t('catalog.admin.scanningVersion', { version: version.number }) }}</p>
          <div v-else-if="version.held" class="mt-3 space-y-3">
            <p v-if="asks[version.id]?.length" class="text-sm">
              {{ t('catalog.admin.heldVersion', { version: version.number }) }}
              <UBadge v-for="ask in asks[version.id]" :key="ask" variant="subtle" size="sm" color="warning" class="ml-1 font-mono" :label="ask" />
            </p>
            <p v-else class="text-sm">{{ t('catalog.admin.flaggedVersion', { version: version.number }) }}</p>
            <AdminAddonReview v-if="project.type === 'addon'" :model-value="heldReview[version.id] ?? []" :version="version" @update:model-value="heldReview[version.id] = $event" />
            <UTextarea :model-value="heldNote(version.id)" :rows="2" :maxlength="4000" :placeholder="t('catalog.staffReplyPlaceholder')" class="w-full" @update:model-value="setHeldNote(version.id, String($event))" />
            <div class="flex flex-wrap gap-2">
              <UButton color="success" variant="soft" icon="i-uil-check-circle" :disabled="project.type === 'addon' && !addonReviewDone(heldReview[version.id])" :loading="busy === `approve:${version.id}`" :label="t('catalog.admin.releaseVersion')" @click="reviewVersion(version, 'approve')" />
              <UButton color="error" variant="soft" icon="i-uil-times-square" :disabled="!heldNote(version.id).trim()" :loading="busy === `reject:${version.id}`" :label="t('catalog.admin.rejectVersion')" @click="reviewVersion(version, 'reject')" />
            </div>
          </div>
        </div>
      </section>

      <ProjectModeration :key="project.slug" :slug="project.slug" class="!mt-0" data-step="conversation" />

      <section class="workspace-panel" data-step="decision">
        <h2 class="mb-1">{{ t('catalog.case.decision') }}</h2>
        <p class="mb-4 text-xs text-dimmed">{{ t('catalog.admin.moderationHint') }}</p>
        <UTextarea v-model="note" :rows="3" :maxlength="4000" :placeholder="t('catalog.staffReplyPlaceholder')" class="w-full" />
        <div class="mt-3 flex flex-wrap gap-2">
          <UButton color="success" variant="soft" icon="i-uil-check-circle" :disabled="project.type === 'addon' && !addonReviewDone(addonReview)" :loading="busy === 'approve'" :label="t('catalog.admin.approve')" @click="moderate('approve')" />
          <UButton color="error" variant="soft" icon="i-uil-times-square" :disabled="!note.trim()" :loading="busy === 'reject'" :label="t('catalog.admin.reject')" @click="moderate('reject')" />
          <UButton color="error" variant="soft" icon="i-uil-trash-alt" :disabled="!note.trim()" :loading="busy === 'remove'" :label="t('catalog.admin.remove')" @click="moderate('remove')" />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.case-facts { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 16px; font-size: .875rem; }
.case-facts dt { color: var(--ui-text-muted); }
</style>
