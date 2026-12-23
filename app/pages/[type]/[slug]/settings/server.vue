<script setup lang="ts">
import type { CatalogProjectData } from '~/types/catalog'

const route = useRoute()
const { t, locale } = useI18n()

const slug = computed(() => String(route.params.slug ?? ''))
const { project, refresh } = useProjectEditor(slug)

const form = reactive({
  address: '',
  bedrock: '',
  region: undefined as string | undefined,
  languages: [] as string[],
  recommended: undefined as string | undefined,
  packVersion: undefined as string | undefined,
  gameVersions: [] as string[],
})
const modded = ref(false)
const packSlug = ref('')
const pack = ref<CatalogProjectData | null>(null)

watch(project, async (value) => {
  if (!value) return
  const server = value.meta?.server as ServerInfo | undefined
  Object.assign(form, {
    address: server?.address ?? '',
    bedrock: server?.bedrock ?? '',
    region: server?.region ?? undefined,
    languages: [...(server?.languages ?? [])],
    recommended: server?.recommended ?? undefined,
    packVersion: server?.packVersion ?? undefined,
    gameVersions: [...value.gameVersions],
  })
  modded.value = Boolean(server?.packVersion)
}, { immediate: true })

const { data: manifest } = useFetch<{ versions: PickableVersion[] }>('/api/catalog/game-versions', {
  server: false, lazy: true, default: () => ({ versions: [] }),
})

const regions = computed(() => SERVER_REGIONS.map(value => ({ value, label: t(`catalog.server.regions.${value}`) })))
const languages = computed(() => sortedLanguages(SERVER_LANGUAGES, locale.value).map(value => ({ value, label: languageName(value, locale.value) })))
const packVersions = computed(() => (pack.value?.versions ?? []).map(version => ({
  value: version.id, label: `${version.number} · ${version.gameVersions.join(', ')}`,
})))

const busy = ref('')
const saved = ref(false)
const problem = ref('')
const tested = ref<{ online: boolean, players?: number, max?: number, version?: string } | null>(null)

async function run(what: string, work: () => Promise<void>) {
  busy.value = what
  problem.value = ''
  try { await work() }
  catch (e: any) { problem.value = e?.data?.statusMessage || t('auth.genericError') }
  finally { busy.value = '' }
}

const findPack = () => run('pack', async () => {
  // A pasted address names the pack in the segment after /pack/.
  const name = /\/pack\/([^/?#]+)/.exec(packSlug.value)?.[1] ?? packSlug.value.trim()
  const found = (await $fetch<{ project: CatalogProjectData }>(`/api/catalog/project/${encodeURIComponent(name)}`)).project
  if (found.type !== 'modpack') {
    problem.value = t('catalog.server.notAPack')
    return
  }
  pack.value = found
  form.packVersion = found.versions[0]?.id
})

const test = () => run('test', async () => {
  tested.value = null
  tested.value = await $fetch('/api/catalog/server-ping', { method: 'POST', body: { address: form.address } })
})

const save = () => run('save', async () => {
  await $fetch(`/api/catalog/project/${encodeURIComponent(project.value!.slug)}`, {
    method: 'PATCH',
    body: { server: { ...form, packVersion: modded.value ? form.packVersion : null, recommended: modded.value ? null : form.recommended } },
  })
  await refresh()
  saved.value = true
  setTimeout(() => (saved.value = false), 4000)
})
</script>

<template>
  <div class="rounded-2xl border border-panel-line bg-panel p-6">
    <h2 class="mb-1 text-lg font-semibold">{{ t('catalog.projectTabs.server') }}</h2>
    <p class="mb-5 text-sm text-muted">{{ t('catalog.settingsHint.server') }}</p>

    <UAlert v-if="problem" color="error" variant="subtle" class="mb-4 rounded-2xl"
      icon="i-uil-exclamation-triangle" :description="problem" />

    <div class="space-y-5">
      <UFormField :label="t('catalog.server.address')" required>
        <div class="flex gap-2">
          <UInput v-model="form.address" class="flex-1" placeholder="play.example.com" autocomplete="off"
            @update:model-value="tested = null" @blur="form.address && !tested && !busy && test()" />
          <UButton color="neutral" variant="subtle" class="rounded-xl" :label="t('catalog.server.test')"
            :loading="busy === 'test'" :disabled="!form.address" @click="test" />
        </div>
        <p v-if="tested" role="status" class="mt-2 text-sm" :class="tested.online ? 'text-success' : 'text-warning'">
          {{ tested.online
            ? t('catalog.server.testOnline', { n: tested.players, max: tested.max, version: tested.version })
            : t('catalog.server.testOffline') }}
        </p>
        <p v-else class="mt-2 text-xs text-dimmed">{{ t('catalog.server.srvHint') }}</p>
      </UFormField>

      <UFormField :label="t('catalog.server.bedrock')" :hint="t('catalog.server.optional')">
        <UInput v-model="form.bedrock" class="w-full" placeholder="bedrock.example.com:19132" />
      </UFormField>

      <div class="grid gap-5 sm:grid-cols-2">
        <UFormField :label="t('catalog.server.region')" required>
          <USelect v-model="form.region" :items="regions" value-key="value" class="w-full" />
        </UFormField>
        <UFormField :label="t('catalog.server.languages')" :hint="t('catalog.server.optional')">
          <USelectMenu v-model="form.languages" :items="languages" value-key="value" multiple class="w-full" />
        </UFormField>
      </div>

      <USwitch v-model="modded" :label="t('catalog.server.modded')" :description="t('catalog.server.moddedHint')" />

      <template v-if="modded">
        <UFormField :label="t('catalog.server.pack')" :help="t('catalog.server.packHelp')">
          <div class="flex gap-2">
            <UInput v-model="packSlug" class="flex-1" :placeholder="form.packVersion && !pack ? t('catalog.server.packKept') : '/pack/…'" @keydown.enter.prevent="findPack" />
            <UButton color="neutral" variant="subtle" class="rounded-xl" :label="t('catalog.search')"
              :loading="busy === 'pack'" :disabled="!packSlug.trim()" @click="findPack" />
          </div>
        </UFormField>
        <UFormField v-if="pack" :label="pack.title">
          <USelect v-model="form.packVersion" :items="packVersions" value-key="value" class="w-full" />
        </UFormField>
      </template>

      <template v-else>
        <UFormField :label="t('catalog.server.supported')">
          <ProjectGameVersionPicker v-model="form.gameVersions" :versions="manifest.versions" />
        </UFormField>
        <UFormField :label="t('catalog.server.recommended')" required>
          <USelect v-model="form.recommended" :items="form.gameVersions" class="w-full sm:w-60" :disabled="!form.gameVersions.length" />
        </UFormField>
      </template>
    </div>

    <div class="mt-6 flex items-center gap-3">
      <UButton class="rounded-xl" :label="t('account.save')" :loading="busy === 'save'" @click="save" />
      <span v-if="saved" class="text-sm text-primary">{{ t('account.saved') }}</span>
    </div>
  </div>
</template>
