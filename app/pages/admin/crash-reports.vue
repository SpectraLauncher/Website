<script setup lang="ts">
interface CrashGroup {
  signature: string
  count: number
  last: number
  title: string
  mc: string[] | null
  loaders: string[] | null
  versions: string[] | null
  systems: string[] | null
}
interface CrashReport {
  id: string
  created: number
  title: string
  version: string | null
  os: string | null
  arch: string | null
  mc: string | null
  loader: string | null
  code: number | null
}

type FullReport = CrashReport & { report: string, log: string | null }

definePageMeta({ middleware: 'admin', layout: 'admin' })

const { t, locale } = useI18n()

const { data, status, refresh } = await useFetch<{ totals: Record<'day' | 'week' | 'all' | 'crashes', number>, groups: CrashGroup[] }>('/api/admin/crash-reports')
const groups = computed(() => data.value?.groups ?? [])

const chosen = ref<CrashGroup | null>(null)
const reports = ref<CrashReport[]>([])
const report = ref<FullReport | null>(null)
const part = ref('report')
const open = ref(false)
const number = ref('')
const busy = ref(false)
const failed = ref(false)

async function load(what: () => Promise<void>) {
  busy.value = true
  failed.value = false
  try { await what() }
  catch { failed.value = true }
  finally { busy.value = false }
}

const show = (group: CrashGroup) => load(async () => {
  const found = await $fetch<{ reports: CrashReport[] }>('/api/admin/crash-reports', { query: { signature: group.signature } })
  chosen.value = group
  reports.value = found.reports
})

const read = (id: string) => load(async () => {
  report.value = await $fetch<FullReport>(`/api/admin/crash-reports/${encodeURIComponent(id)}`)
  part.value = 'report'
  open.value = true
})

const when = (ms: number) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms))

const parts = computed(() => [
  { value: 'report', label: t('crashReports.report') },
  { value: 'log', label: t('crashReports.log') },
])
const shown = computed(() => (part.value === 'log' ? report.value?.log : report.value?.report) ?? '')

const copied = ref(false)
watch([part, report], () => { copied.value = false })

const copy = (text: string) => load(async () => {
  await navigator.clipboard.writeText(text)
  copied.value = true
})

const seenIn = (group: CrashGroup) => [
  group.mc?.length && `Minecraft ${group.mc.join(', ')}`, group.loaders?.join(', '),
  group.versions?.length && `Spectra ${group.versions.join(', ')}`, group.systems?.join(', '),
].filter(Boolean).join(' · ')

const about = (entry: CrashReport) => [
  entry.mc && `Minecraft ${entry.mc}`, entry.loader, entry.version && `Spectra ${entry.version}`,
  [entry.os, entry.arch].filter(Boolean).join(' '), entry.code !== null && `${t('crashReports.code')} ${entry.code}`,
].filter(Boolean).join(' · ')

useSeoMeta({ title: () => t('crashReports.title'), robots: 'noindex' })
</script>

<template>
  <div class="min-w-0">
    <UiPageHeader :title="t('crashReports.title')" :description="t('crashReports.lead')">
      <UButton variant="subtle" color="neutral" icon="i-uil-redo" :loading="status === 'pending'" :label="t('catalog.admin.refresh')" @click="chosen = null; refresh()" />
    </UiPageHeader>

    <dl v-if="data" class="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <div v-for="key in (['day', 'week', 'all', 'crashes'] as const)" :key="key" class="rounded-2xl border border-raised-line bg-raised p-4">
        <dt class="text-xs text-muted">{{ t(`crashReports.totals.${key}`) }}</dt>
        <dd class="mt-1 font-mono text-2xl font-semibold text-highlighted">{{ data.totals[key].toLocaleString(locale) }}</dd>
      </div>
    </dl>

    <form class="mb-4 flex flex-wrap items-center gap-2" @submit.prevent="number.trim() && read(number.trim())">
      <UInput v-model="number" class="w-56" :placeholder="t('crashReports.number')" :aria-label="t('crashReports.number')" />
      <UButton type="submit" color="neutral" variant="subtle" icon="i-uil-search" :loading="busy" :label="t('crashReports.find')" />
    </form>

    <UAlert v-if="failed" color="error" variant="subtle" class="mb-4" icon="i-uil-exclamation-circle" :description="t('crashReports.failed')" />

    <UiPanel v-if="chosen" class="overflow-hidden">
      <div class="flex items-center gap-3 border-b border-panel-line p-4">
        <UButton color="neutral" variant="ghost" icon="i-uil-angle-left" :aria-label="t('crashReports.back')" @click="chosen = null" />
        <p class="min-w-0 break-words font-mono text-sm text-highlighted">{{ chosen.title }}</p>
      </div>
      <button
        v-for="entry in reports"
        :key="entry.id"
        type="button"
        class="flex w-full flex-wrap items-center gap-x-4 gap-y-1 border-b border-raised-line px-4 py-3 text-left text-sm transition-colors last:border-b-0 hover:bg-raised"
        @click="read(entry.id)"
      >
        <span class="font-mono text-xs text-dimmed">{{ when(entry.created) }}</span>
        <span class="text-muted">{{ about(entry) }}</span>
        <span class="ml-auto font-mono text-xs text-dimmed">{{ entry.id }}</span>
      </button>
    </UiPanel>

    <UiPanel v-else class="overflow-hidden">
      <button
        v-for="group in groups"
        :key="group.signature"
        type="button"
        class="flex w-full items-center gap-4 border-b border-raised-line px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-raised"
        @click="show(group)"
      >
        <span class="w-10 shrink-0 text-right font-mono text-sm font-semibold text-highlighted">{{ group.count }}</span>
        <span class="min-w-0 flex-1">
          <span class="block truncate font-mono text-sm text-default" :title="group.title">{{ group.title }}</span>
          <span class="block truncate text-xs text-dimmed">{{ seenIn(group) }}</span>
        </span>
        <span class="shrink-0 font-mono text-xs text-dimmed">{{ when(group.last) }}</span>
      </button>

      <p v-if="!groups.length" class="p-12 text-center text-sm text-dimmed">
        {{ status === 'pending' ? '…' : t('crashReports.empty') }}
      </p>
    </UiPanel>

    <UModal v-model:open="open" fullscreen :title="report?.title" :description="report ? about(report) : ''">
      <template #body>
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <UTabs v-model="part" :items="parts" :content="false" variant="link" />
          <UButton v-if="shown" color="neutral" variant="subtle" icon="i-uil-copy" :label="copied ? t('crashReports.copied') : t('crashReports.copy')" @click="copy(shown)" />
        </div>
        <pre v-if="shown" class="whitespace-pre-wrap break-words font-mono text-xs text-muted">{{ shown }}</pre>
        <p v-else class="p-12 text-center text-sm text-dimmed">{{ t('crashReports.noLog') }}</p>
      </template>
    </UModal>
  </div>
</template>
