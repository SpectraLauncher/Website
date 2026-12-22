<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const { ask } = useConfirm()
const localePath = useLocalePath()

const slug = computed(() => String(route.params.slug ?? ''))
const type = computed(() => String(route.params.type ?? ''))
const versionId = computed(() => String(route.params.version ?? ''))

const { data: editor, project, refresh, may } = useProjectEditor(slug)

const busy = ref('')
const problem = ref('')
const notice = ref('')
const serverBusy = ref<'upload' | 'remove' | null>(null)
const serverProblem = ref('')
const serverNotice = ref('')
const serverInput = useTemplateRef<HTMLInputElement>('serverInput')

const path = computed(() => `/api/catalog/project/${encodeURIComponent(project.value?.slug ?? '')}`)

const version = computed(() =>
  project.value?.versions.find(entry => entry.id === versionId.value) ?? null)
const forLauncher = computed(() => isLauncherType(project.value?.type))
const serverPack = computed(() => version.value?.files.find(file => file.serverPack) ?? null)
const canEditServerPack = computed(() => project.value?.type === 'modpack' && isLinkable(project.value.status)
  && version.value && !version.value.held && !version.value.scanning && may('upload_version'))
const serverPackUrl = computed(() => `${path.value}/versions/${encodeURIComponent(versionId.value)}/server-pack`)

const draft = reactive({
  number: '',
  name: '',
  channel: 'release',
  changelog: '',
  gameVersions: [] as string[],
  loaders: [] as string[],
})

// The form is filled from the project fetch rather than from a request of its
// own: the editor already has every version, and a second fetch would only be a
// second thing to keep in step.
function fillDraft() {
  const current = version.value
  if (!current) return

  draft.number = current.number
  draft.name = current.name === current.number ? '' : current.name
  draft.channel = current.channel
  draft.changelog = current.changelog ?? ''
  draft.gameVersions = [...current.gameVersions]
  draft.loaders = [...current.loaders]
}
watch(() => version.value?.id, fillDraft, { immediate: true })

watch(versionId, () => {
  serverNotice.value = ''
  serverProblem.value = ''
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

const manual = ref('')
watchEffect(() => { manual.value = draft.gameVersions.join(', ') })

const channelOptions = computed(() =>
  VERSION_CHANNELS.map(value => ({ value, label: t(`catalog.channels.${value}`) })))

// Only the loaders that make sense for this kind of project — offering Iris on
// a plugin is offering a wrong answer.
const loaderOptions = computed(() =>
  loadersForType(project.value?.type as ProjectType).map(value => ({ value, label: t(`catalog.loaderNames.${value}`, value) })))

const when = (ms: number) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(ms))

const size = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

async function save() {
  busy.value = 'save'
  problem.value = ''
  notice.value = ''

  try {
    await $fetch(`${path.value}/versions/${encodeURIComponent(versionId.value)}`, {
      method: 'PATCH',
      body: forLauncher.value
        ? { name: draft.name, channel: draft.channel, changelog: draft.changelog }
        : {
            number: draft.number,
            name: draft.name,
            channel: draft.channel,
            changelog: draft.changelog,
            gameVersions: versionsFailed.value
              ? manual.value.split(',').map(part => part.trim()).filter(Boolean)
              : draft.gameVersions,
            loaders: draft.loaders,
          },
    })
    await refresh()
    fillDraft()
    notice.value = t('catalog.version.saved')
  }
  catch (e: any) { problem.value = e?.data?.statusMessage || t('auth.genericError') }
  finally { busy.value = '' }
}

async function uploadServerPack(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || serverBusy.value) return

  serverBusy.value = 'upload'
  serverNotice.value = ''
  serverProblem.value = ''
  const targetVersion = versionId.value
  const previous = serverPack.value?.id ?? ''
  try {
    await $fetch(serverPackUrl.value, {
      method: 'PUT',
      query: { filename: file.name, previous },
      headers: { 'content-type': 'application/octet-stream' },
      body: await file.arrayBuffer(),
    })
    await refresh()
    if (versionId.value === targetVersion) serverNotice.value = t('catalog.serverPack.updated')
  }
  catch (error: any) {
    if (versionId.value !== targetVersion) return
    serverProblem.value = error?.statusCode === 422
      ? t('catalog.serverPack.scanRejected')
      : error?.data?.statusMessage || t('auth.genericError')
  }
  finally { serverBusy.value = null }
}

async function removeServerPack() {
  const file = serverPack.value
  if (!file || serverBusy.value) return
  const targetVersion = versionId.value
  const ok = await ask({
    title: t('catalog.serverPack.remove'),
    body: t('catalog.serverPack.confirmRemove', { filename: file.filename }),
    confirmLabel: t('catalog.serverPack.remove'),
    danger: true,
  })
  if (!ok || targetVersion !== versionId.value || serverBusy.value) return

  serverBusy.value = 'remove'
  serverNotice.value = ''
  serverProblem.value = ''
  try {
    await $fetch(serverPackUrl.value, { method: 'DELETE', query: { previous: file.id } })
    await refresh()
    if (versionId.value === targetVersion) serverNotice.value = t('catalog.serverPack.removed')
  }
  catch (error: any) {
    if (versionId.value === targetVersion) serverProblem.value = error?.data?.statusMessage || t('auth.genericError')
  }
  finally { serverBusy.value = null }
}

const onModrinth = computed(() => editor.value?.modrinth?.versions[versionId.value] ?? null)

async function pushToModrinth() {
  busy.value = 'modrinth'
  problem.value = ''
  notice.value = ''
  try {
    const res = await $fetch<{ skippedDependencies: number }>(
      `${path.value}/versions/${encodeURIComponent(versionId.value)}/modrinth`, { method: 'POST' })
    await refresh()
    notice.value = res.skippedDependencies
      ? t('catalog.version.modrinthPushedSkipped', { n: res.skippedDependencies })
      : t('catalog.version.modrinthPushed')
  }
  catch (e: any) { problem.value = e?.data?.statusMessage || t('auth.genericError') }
  finally { busy.value = '' }
}

async function remove() {
  const current = version.value
  if (!current) return

  const ok = await ask({
    title: t('catalog.version.remove'),
    body: current.number,
    confirmLabel: t('catalog.version.remove'),
    danger: true,
  })
  if (!ok) return

  busy.value = 'delete'
  problem.value = ''

  try {
    await $fetch(`${path.value}/versions/${encodeURIComponent(versionId.value)}`, { method: 'DELETE' })
    await refresh()
    // The settings live under the project's own prefix; /project/<slug> is only
    // ever a redirect to the canonical address and has no settings beneath it.
    await router.push(localePath(`/${type.value}/${slug.value}/settings/versions`))
  }
  catch (e: any) { problem.value = e?.data?.statusMessage || t('auth.genericError') }
  finally { busy.value = '' }
}

useSeoMeta({ title: () => t('catalog.version.editTitle'), robots: 'noindex' })
</script>

<template>
  <div class="space-y-5">
    <NuxtLink
      :to="localePath(`/${type}/${slug}/settings/versions`)"
      class="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-highlighted"
    >
      <UIcon name="i-uil-angle-left" class="size-4" />
      {{ t('catalog.version.back') }}
    </NuxtLink>

    <UAlert
      v-if="problem"
      color="error"
      variant="subtle"
      class="rounded-2xl"
      icon="i-uil-exclamation-triangle"
      :description="problem"
    />
    <UAlert
      v-if="notice"
      color="success"
      variant="subtle"
      class="rounded-2xl"
      icon="i-uil-check"
      :description="notice"
    />

    <UiPanel v-if="!version" class="p-12 text-center">
      <UIcon name="i-uil-package" class="mx-auto size-10 text-dimmed" />
      <p class="mt-3 text-sm text-muted">{{ t('catalog.notFound') }}</p>
    </UiPanel>

    <template v-else>
      <UiPanel class="p-5 sm:p-6">
        <h2 class="text-lg font-bold text-highlighted">{{ t('catalog.version.editTitle') }}</h2>
        <p class="mt-1 text-sm text-muted">{{ t('catalog.version.editHint') }}</p>

        <div class="mt-5 grid gap-3 sm:grid-cols-2">
          <UFormField :label="t('catalog.versionNumber')" :help="forLauncher ? t('catalog.numberFromFile') : undefined">
            <UInput v-model="draft.number" :disabled="forLauncher" class="w-full" placeholder="1.0.0" />
          </UFormField>
          <UFormField :label="t('catalog.versionName')">
            <UInput v-model="draft.name" class="w-full" :placeholder="draft.number" />
          </UFormField>
          <UFormField :label="t('catalog.channel')">
            <USelect v-model="draft.channel" :items="channelOptions" value-key="value" class="w-full" />
          </UFormField>
          <UFormField v-if="forLauncher" :label="t('catalog.launcherVersion')" :help="t('catalog.launcherFromFile')">
            <ProjectLauncherRange :meta="version?.meta" />
          </UFormField>
          <UFormField v-else :label="t('catalog.loaders')">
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
              <UInput v-model="manual" class="w-full" placeholder="1.21.1, 1.21.4" />
            </UFormField>
          </div>
        </div>

        <UFormField :label="t('catalog.changelog')" class="mt-3">
          <UiMarkdownEditor v-model="draft.changelog" :rows="10" />
        </UFormField>

        <div class="mt-5 flex flex-wrap gap-2">
          <UButton
            icon="i-uil-check"
            :disabled="!draft.number.trim()"
            :loading="busy === 'save'"
            :label="t('catalog.version.save')"
            @click="save"
          />
          <UButton
            variant="subtle"
            color="neutral"
            icon="i-uil-external-link-alt"
            :label="t('catalog.version.openNewTab')"
            :to="localePath(`${project!.path}/version/${version.id}`)"
            target="_blank"
          />
          <UButton
            v-if="onModrinth"
            variant="subtle"
            color="neutral"
            icon="i-simple-icons-modrinth"
            :label="t('catalog.version.onModrinth')"
            :to="onModrinth"
            target="_blank"
          />
          <UButton
            v-else-if="editor?.modrinth && !version.held"
            variant="subtle"
            color="neutral"
            icon="i-simple-icons-modrinth"
            :loading="busy === 'modrinth'"
            :label="t('catalog.version.pushToModrinth')"
            @click="pushToModrinth"
          />
        </div>
      </UiPanel>

      <UiPanel class="overflow-hidden">
        <div class="px-5 pb-3 pt-4">
          <h3 class="text-base font-bold text-highlighted">{{ t('catalog.version.files') }}</h3>
          <p class="mt-1 text-xs text-dimmed">{{ t(canEditServerPack ? 'catalog.serverPack.clientReadOnly' : 'catalog.version.filesReadOnly') }}</p>
        </div>

        <div
          v-for="file in version.files.filter(file => !canEditServerPack || !file.serverPack)"
          :key="file.id"
          class="flex flex-wrap items-center gap-3 border-t border-raised-line px-5 py-3"
        >
          <UIcon name="i-uil-file" class="size-4 shrink-0 text-dimmed" />
          <span class="min-w-0 flex-1 break-all font-mono text-xs text-default">{{ file.filename }}</span>
          <UBadge v-if="file.serverPack || file.primary" size="sm" variant="subtle"
            :label="t(file.serverPack ? 'catalog.serverPack.server' : 'catalog.primary')" />
          <span class="font-mono text-xs text-dimmed">{{ size(file.size) }}</span>
        </div>

        <section v-if="canEditServerPack" class="space-y-3 border-t border-raised-line px-5 py-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0 flex-1 basis-52">
              <h4 class="flex items-center gap-2 text-sm font-semibold text-highlighted">
                <UIcon name="i-uil-server" class="size-4 shrink-0 text-muted" aria-hidden="true" />
                {{ t('catalog.serverPack.server') }}
              </h4>
              <p v-if="serverPack" class="mt-1 break-all ps-6 text-sm text-muted">
                {{ serverPack.filename }} · {{ size(serverPack.size) }}
              </p>
              <p v-else class="mt-1 ps-6 text-sm text-muted">{{ t('catalog.serverPack.hint') }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <input ref="serverInput" type="file" accept=".zip,.mrpack" class="hidden" @change="uploadServerPack">
              <UButton size="sm" color="neutral" variant="outline"
                :label="t(serverPack ? 'catalog.serverPack.replace' : 'catalog.serverPack.choose')"
                :icon="serverPack ? 'i-uil-sync' : 'i-uil-plus'" :disabled="Boolean(serverBusy)"
                :loading="serverBusy === 'upload'" @click="serverInput?.click()" />
              <UButton v-if="serverPack" size="sm" color="error" variant="ghost" icon="i-uil-trash-alt"
                :label="t('catalog.serverPack.remove')" :disabled="Boolean(serverBusy)"
                :loading="serverBusy === 'remove'" @click="removeServerPack" />
            </div>
          </div>
          <p v-if="serverBusy === 'upload'" role="status" class="text-sm text-muted">{{ t('catalog.serverPack.scanning') }}</p>
          <p v-else-if="serverProblem" role="alert" class="text-sm text-error">{{ serverProblem }}</p>
          <p v-else-if="serverNotice" role="status" class="text-sm text-success">{{ serverNotice }}</p>
        </section>

        <p class="border-t border-raised-line px-5 py-3 text-xs text-dimmed">
          {{ t('catalog.version.published') }} {{ when(version.created) }}
        </p>
      </UiPanel>

      <UiPanel v-if="may('delete_version')" class="border-error/40 p-5 sm:p-6">
        <h3 class="text-base font-bold text-error">{{ t('catalog.version.remove') }}</h3>
        <p class="mt-1 max-w-prose text-sm text-muted">{{ t('catalog.version.removeHint') }}</p>
        <UButton
          class="mt-4"
          color="error"
          variant="subtle"
          icon="i-uil-trash-alt"
          :loading="busy === 'delete'"
          :label="t('catalog.version.remove')"
          @click="remove"
        />
      </UiPanel>
    </template>
  </div>
</template>
