<script setup lang="ts">
interface Upload {
  filename: string
  size: number
  sha1: string
  sha512: string
  url: string
  token: string
}

interface Analysis {
  version: string | null
  channel: string
  loaders: string[]
  gameVersions: string[]
  gameVersionRange: string | null
  environment: string[]
  meta: Record<string, unknown>
  warnings: Array<{ code: string, params: Record<string, string> }>
}

const route = useRoute()
const { t, locale } = useI18n()
const { ask } = useConfirm()
const localePath = useLocalePath()

const slug = computed(() => String(route.params.slug ?? ''))
const { project, refresh } = useProjectEditor(slug)
const origin = useRequestURL().origin
const toast = useToast()

const reviewFile = computed(() => {
  const current = project.value
  if (!current || !isListed(current.status)) return null

  for (const version of current.versions) {
    if (version.held || version.scanning) continue
    const file = version.files.find(file => file.primary && file.url) ?? version.files.find(file => file.url)
    if (file?.url) return { filename: file.filename, url: new URL(file.url, origin).href }
  }
  return null
})

async function copyReviewLink() {
  if (!reviewFile.value) return
  try {
    await navigator.clipboard.writeText(reviewFile.value.url)
    toast.add({ title: t('catalog.projectActions.copied'), icon: 'i-uil-check' })
  }
  catch { toast.add({ title: t('auth.genericError'), color: 'error' }) }
}

const busy = ref('')
const problem = ref('')

const path = computed(() => `/api/catalog/project/${encodeURIComponent(project.value?.slug ?? '')}`)

const when = (ms: number) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(ms))

const size = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// The file is the first step and everything else follows from it: a jar carries
// its loader, its game versions and its own version number, and it does not get
// them wrong the way a person filling a form does.
const upload = ref<Upload | null>(null)
const serverUpload = ref<Upload | null>(null)
const clientInput = useTemplateRef<HTMLInputElement>('clientInput')
const serverInput = useTemplateRef<HTMLInputElement>('serverInput')
const analysis = ref<Analysis | null>(null)
const forModpack = computed(() => project.value?.type === 'modpack')

const draft = reactive({
  number: '',
  name: '',
  channel: 'release',
  changelog: '',
  gameVersions: [] as string[],
  loaders: [] as string[],
})

const gameVersions = ref<PickableVersion[]>([])
const versionsFailed = ref(false)

onMounted(async () => {
  try {
    const res = await $fetch<{ versions: PickableVersion[] }>('/api/catalog/game-versions')
    gameVersions.value = res.versions
    versionsFailed.value = !res.versions.length
  }
  catch { versionsFailed.value = true }
})

const dropping = ref(0)

async function take(file: File, forServer = false) {
  if (busy.value) return
  if (forModpack.value && !forServer && !/\.mrpack$/i.test(file.name)) {
    problem.value = t('catalog.serverPack.clientFormat')
    return
  }
  busy.value = forServer ? 'server-upload' : 'upload'
  problem.value = ''
  try {
    const res = await $fetch<{ file: Upload, analysis: Analysis | null }>(
      `${path.value}/analyze`,
      {
        method: 'POST',
        query: { filename: file.name, serverPack: forServer ? '1' : undefined },
        body: await file.arrayBuffer(),
        headers: { 'content-type': 'application/octet-stream' },
      },
    )
    const other = forServer ? upload.value : serverUpload.value
    if (res.file.filename.toLowerCase() === other?.filename.toLowerCase() || res.file.sha512 === other?.sha512) {
      problem.value = t('catalog.serverPack.distinct')
      return
    }
    if (forServer) {
      serverUpload.value = res.file
      return
    }

    upload.value = res.file
    analysis.value = res.analysis
    if (!res.analysis) return

    // Read out of the archive, and still editable: the reader is right almost
    // always, and "almost" is why the fields are not locked.
    draft.number = res.analysis.version ?? draft.number
    draft.channel = res.analysis.channel || draft.channel
    draft.loaders = [...res.analysis.loaders]
    draft.gameVersions = [...res.analysis.gameVersions]
    draft.name = [project.value?.title, draft.number].filter(Boolean).join(' ') || draft.name
  }
  catch (e: any) {
    problem.value = e?.data?.statusMessage || t('auth.genericError')
  }
  finally { busy.value = '' }
}

async function pick(event: Event, forServer = false) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) await take(file, forServer)
  input.value = ''
}

async function dropFile(event: DragEvent) {
  dropping.value = 0
  const file = event.dataTransfer?.files?.[0]
  if (file && !upload.value) await take(file)
}

const ready = computed(() => !busy.value && Boolean(upload.value) && Boolean(draft.number.trim()))
const forLauncher = computed(() => isLauncherType(project.value?.type))

async function create() {
  if (!ready.value || !upload.value) return
  busy.value = 'create'
  problem.value = ''
  try {
    await $fetch(`${path.value}/versions`, {
      method: 'POST',
      body: {
        number: draft.number.trim(),
        name: draft.name.trim() || draft.number.trim(),
        channel: draft.channel,
        changelog: draft.changelog,
        gameVersions: draft.gameVersions,
        loaders: draft.loaders,
        meta: analysis.value?.meta ?? {},
        files: [
          { ...upload.value, primary: true },
          ...(serverUpload.value ? [{ ...serverUpload.value, primary: false, serverPack: true }] : []),
        ],
      },
    })

    upload.value = null
    serverUpload.value = null
    analysis.value = null
    draft.number = ''
    draft.name = ''
    draft.changelog = ''
    draft.gameVersions = []
    draft.loaders = []

    await refresh()
  }
  catch (e: any) {
    problem.value = e?.data?.statusMessage || t('auth.genericError')
  }
  finally { busy.value = '' }
}

async function remove(version: { id: string, name: string }) {
  const ok = await ask({
    title: t('catalog.confirmDeleteVersion', { name: version.name }),
    confirmLabel: t('catalog.admin.delete'),
    danger: true,
  })
  if (!ok) return

  busy.value = version.id
  try {
    await $fetch(`${path.value}/versions/${version.id}`, { method: 'DELETE' })
    await refresh()
  }
  catch (e: any) { problem.value = e?.data?.statusMessage || t('auth.genericError') }
  finally { busy.value = '' }
}

const channelOptions = computed(() =>
  VERSION_CHANNELS.map(value => ({ value, label: t(`catalog.channels.${value}`) })))

// Only the loaders that make sense for this kind of project — offering Iris on
// a plugin is offering a wrong answer.
const loaderOptions = computed(() => loadersForType(project.value?.type === 'modpack' ? 'mod' : project.value?.type as ProjectType)
  .map(value => ({ value, label: t(`catalog.loaderNames.${value}`, value) })))
</script>

<template>
  <div class="space-y-6">
    <UAlert
      v-if="problem"
      color="error"
      variant="subtle"
      class="rounded-2xl"
      icon="i-uil-exclamation-triangle"
      :description="problem"
    />

    <div class="rounded-2xl border border-panel-line bg-panel p-6">
      <h2 class="mb-1 text-lg font-semibold">{{ t('catalog.addVersion') }}</h2>
      <p class="mb-5 text-sm text-muted">{{ t('catalog.settingsHint.versions') }}</p>

      <div v-if="!upload" class="rounded-2xl border border-dashed p-6 text-center transition-colors sm:p-8"
        :class="dropping ? 'border-primary bg-primary/5' : 'border-raised-line'"
        @dragenter.prevent="dropping++"
        @dragover.prevent
        @dragleave.prevent="dropping = Math.max(0, dropping - 1)"
        @drop.prevent="dropFile">
        <UIcon name="i-uil-upload" class="mx-auto size-8 text-dimmed" />
        <p class="mt-3 text-sm text-muted">
          {{ dropping ? t('catalog.dropHere') : t('catalog.dropFileHint') }}
        </p>
        <input ref="clientInput" type="file" class="hidden" :accept="forModpack ? '.mrpack' : undefined" @change="pick($event)">
        <UButton class="mt-4" color="neutral" variant="outline" icon="i-uil-file"
          :label="t(forModpack ? 'catalog.serverPack.chooseClient' : 'catalog.chooseFile')"
          :disabled="Boolean(busy)" :loading="busy === 'upload'" @click="clientInput?.click()" />
      </div>

      <template v-else>
        <div class="flex flex-wrap items-center gap-3 rounded-xl border border-raised-line bg-raised p-3">
          <UIcon name="i-uil-file" class="size-5 shrink-0 text-dimmed" />
          <span class="min-w-0 flex-1">
            <span v-if="forModpack" class="block text-sm font-medium">{{ t('catalog.serverPack.client') }}</span>
            <span class="block break-all font-mono text-xs">{{ upload.filename }}</span>
            <span class="block text-xs text-dimmed">{{ size(upload.size) }}</span>
          </span>
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-uil-times"
            :aria-label="t('catalog.cancel')"
            :disabled="Boolean(busy)"
            @click="upload = null; analysis = null"
          />
        </div>
      </template>

      <div v-if="forModpack" class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-panel-line pt-4">
        <UIcon name="i-uil-server" class="size-5 shrink-0 text-muted" aria-hidden="true" />
        <div class="min-w-0 flex-1 basis-40">
          <p class="text-sm font-medium text-highlighted">{{ t('catalog.serverPack.server') }}</p>
          <p v-if="serverUpload" class="break-all text-xs text-muted">
            {{ serverUpload.filename }} · {{ size(serverUpload.size) }}
          </p>
          <p v-else class="text-sm text-muted">{{ t('catalog.serverPack.hint') }}</p>
        </div>
        <input ref="serverInput" type="file" accept=".zip,.mrpack" class="hidden" @change="pick($event, true)">
        <UButton v-if="serverUpload" size="sm" color="neutral" variant="ghost" icon="i-uil-times"
          :disabled="Boolean(busy)" :aria-label="t('catalog.serverPack.remove')" @click="serverUpload = null" />
        <UButton v-else size="sm" color="neutral" variant="outline" icon="i-uil-plus"
          :label="t('catalog.serverPack.choose')" :disabled="Boolean(busy)" :loading="busy === 'server-upload'"
          @click="serverInput?.click()" />
      </div>

      <template v-if="upload">
        <ul v-if="analysis?.warnings.length" class="mt-3 space-y-1">
          <li
            v-for="warning in analysis.warnings"
            :key="warning.code"
            class="flex gap-2 text-xs text-warning"
          >
            <UIcon name="i-uil-exclamation-circle" class="mt-0.5 size-3.5 shrink-0" />
            {{ t(warning.code, warning.params) }}
          </li>
        </ul>

        <p class="mt-4 text-xs text-dimmed">{{ t('catalog.readFromFile') }}</p>

        <div class="mt-2 grid gap-3 sm:grid-cols-2">
          <UFormField :label="t('catalog.versionNumber')" :help="forLauncher ? t('catalog.numberFromFile') : undefined">
            <UInput v-model="draft.number" :disabled="forLauncher" class="w-full" placeholder="1.0.0" />
          </UFormField>
          <UFormField :label="t('catalog.versionName')">
            <UInput v-model="draft.name" class="w-full" />
          </UFormField>
          <UFormField :label="t('catalog.channel')">
            <USelect v-model="draft.channel" :items="channelOptions" value-key="value" class="w-full" />
          </UFormField>
          <UFormField v-if="forLauncher" :label="t('catalog.launcherVersion')" :help="t('catalog.launcherFromFile')">
            <ProjectLauncherRange :meta="analysis?.meta" />
          </UFormField>
          <UFormField v-if="!forLauncher" :label="t('catalog.loaders')">
            <USelectMenu
              v-model="draft.loaders"
              multiple
              :items="loaderOptions"
              value-key="value"
              :placeholder="t('catalog.loaders')"
              class="w-full"
            />
          </UFormField>
          <div v-if="!forLauncher" class="sm:col-span-2">
            <UFormField :label="t('catalog.gameVersions')">
              <ProjectGameVersionPicker v-model="draft.gameVersions" :versions="gameVersions" />
            </UFormField>

            <!-- The manifest comes from Mojang, so it can be unreachable. Typing
                 them in is worse than picking, and better than not publishing. -->
            <UFormField
              v-if="versionsFailed"
              class="mt-2"
              :label="t('catalog.gameVersionsManual')"
              :help="t('catalog.gameVersionsManualHint')"
            >
              <UInput
                :model-value="draft.gameVersions.join(', ')"
                class="w-full"
                placeholder="1.20.1, 1.21"
                @update:model-value="(v: string) => draft.gameVersions = String(v)
                  .split(/[\s,]+/).map(s => s.trim()).filter(Boolean)"
              />
            </UFormField>
          </div>
        </div>

        <UFormField :label="t('catalog.changelog')" class="mt-3">
          <UiMarkdownEditor v-model="draft.changelog" :rows="8" />
        </UFormField>

        <UButton
          class="mt-4 rounded-xl"
          icon="i-uil-plus"
          :disabled="!ready"
          :loading="busy === 'create'"
          :label="t('catalog.addVersion')"
          @click="create"
        />
      </template>
    </div>

    <div v-if="project" class="rounded-2xl border border-panel-line bg-panel p-6">
      <h2 class="mb-1 flex items-center gap-2 text-lg font-semibold">
        <UIcon name="i-uil-shield-check" class="size-5 text-muted" />
        {{ t('catalog.modgradeReview.title') }}
      </h2>
      <p class="text-sm text-muted">
        {{ reviewFile ? t('catalog.modgradeReview.instructions', { filename: reviewFile.filename }) : t('catalog.modgradeReview.pending') }}
      </p>
      <div v-if="reviewFile" class="mt-4 flex flex-wrap gap-2">
        <UButton
          color="neutral"
          variant="outline"
          icon="i-uil-copy"
          :label="t('catalog.modgradeReview.copyLink')"
          @click="copyReviewLink"
        />
        <UButton
          to="https://modgrade.com/scanner"
          target="_blank"
          rel="noopener noreferrer"
          icon="i-uil-external-link-alt"
          :label="t('catalog.modgradeReview.openScanner')"
        />
      </div>
    </div>

    <div class="rounded-2xl border border-panel-line bg-panel p-6">
      <h2 class="mb-4 text-lg font-semibold">{{ t('catalog.versions') }}</h2>

      <ul v-if="project?.versions.length" class="space-y-2">
        <li
          v-for="version in project.versions"
          :key="version.id"
          class="flex flex-wrap items-center gap-3 rounded-xl border border-raised-line bg-raised p-3"
        >
          <UBadge size="sm" variant="subtle" :label="t(`catalog.channels.${version.channel}`)" />
          <UBadge
            v-if="version.scanning"
            size="sm"
            variant="subtle"
            color="info"
            :title="t('catalog.versionScanningHint')"
            :label="t('catalog.versionScanning')"
          />
          <UBadge
            v-else-if="version.held"
            size="sm"
            variant="subtle"
            color="warning"
            :title="t('catalog.versionHeldHint')"
            :label="t('catalog.versionHeld')"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium">{{ version.name }}</span>
            <span class="block text-xs text-dimmed">
              <ProjectLauncherRange :meta="version.meta" />
              <template v-if="!forLauncher">{{ version.gameVersions.join(', ') || '—' }}</template>
              <template v-if="version.loaders.length"> · {{ version.loaders.join(', ') }}</template>
              · {{ when(version.created) }}
              · {{ t('catalog.fileCount', version.files.length, { n: version.files.length }) }}
            </span>
          </span>
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-uil-edit"
            :aria-label="t('catalog.version.edit')"
            :to="localePath(`/${type}/${slug}/settings/version/${version.id}`)"
          />
          <UButton
            size="xs"
            variant="ghost"
            color="error"
            icon="i-uil-trash-alt"
            :loading="busy === version.id"
            :aria-label="t('catalog.admin.delete')"
            @click="remove(version)"
          />
        </li>
      </ul>

      <p v-else class="text-sm text-dimmed">{{ t('catalog.noVersions') }}</p>
    </div>
  </div>
</template>
