<script setup lang="ts">
import { compatibilityRanges } from '~~/shared/utils/game-version-groups'

const props = defineProps<{ server: PublicServer, gameVersions: string[] }>()

const { t, locale } = useI18n()
const localePath = useLocalePath()
const { copy } = useCopyAddress()

const addresses = computed(() => [
  { value: props.server.address, label: '' },
  ...(props.server.bedrock ? [{ value: props.server.bedrock, label: 'Bedrock' }] : []),
])
const recommended = computed(() => props.server.recommended ?? props.server.pack?.gameVersions[0] ?? null)
const supported = computed(() => compatibilityRanges(props.gameVersions.filter(version => version !== recommended.value)))
const packPath = computed(() => (props.server.pack ? localePath(`/pack/${props.server.pack.slug}`) : ''))
const TAG = 'inline-flex items-center gap-1.5 rounded-full border border-raised-line bg-raised px-2.5 py-1 text-[13px] font-medium text-muted'
</script>

<template>
  <div class="space-y-4 rounded-2xl border border-panel-line bg-panel p-5">
    <h2 class="text-sm font-semibold">{{ t('catalog.server.title') }}</h2>

    <button v-for="entry in addresses" :key="entry.value" type="button"
      class="flex h-12 w-full cursor-pointer items-center gap-2 rounded-2xl border border-raised-line bg-raised px-3 text-left transition hover:border-zinc-600 focus-visible:outline-2 focus-visible:outline-primary active:scale-[.98]"
      :title="t('catalog.server.copy', { address: entry.value })" :aria-label="t('catalog.server.copy', { address: entry.value })" @click="copy(entry.value)">
      <span class="min-w-0 flex-1">
        <span v-if="entry.label" class="block text-xs text-dimmed">{{ entry.label }}</span>
        <span class="block truncate text-sm font-semibold text-highlighted">{{ entry.value }}</span>
      </span>
      <UIcon name="i-uil-copy" class="size-5 shrink-0 text-dimmed" aria-hidden="true" />
    </button>

    <section v-if="server.pack">
      <h3 class="mb-2 text-xs text-dimmed">{{ t('catalog.server.required') }}</h3>
      <div class="flex items-center gap-3 rounded-2xl border border-raised-line bg-raised p-2">
        <CatalogThumb :src="server.pack.icon" fallback="i-uil-archive" class="size-10 shrink-0" />
        <span class="min-w-0 flex-1 text-sm">
          <NuxtLink :to="packPath" class="block truncate font-semibold text-highlighted hover:underline">{{ server.pack.title }}</NuxtLink>
          <NuxtLink :to="`${packPath}/version/${server.pack.versionId}`" class="block truncate text-xs text-dimmed hover:underline">{{ server.pack.number }}</NuxtLink>
        </span>
        <UButton v-if="server.pack.fileId" size="sm" color="neutral" variant="ghost" icon="i-uil-download-alt" external
          :to="`/api/catalog/download/${server.pack.fileId}`" :aria-label="t('catalog.server.downloadPack', { name: server.pack.title })" />
      </div>
    </section>

    <section v-if="recommended">
      <h3 class="mb-2 text-xs text-dimmed">Minecraft: Java Edition</h3>
      <div class="flex flex-wrap gap-1.5">
        <span :class="TAG">{{ recommended }}<template v-if="supported.length"> {{ t('catalog.server.isRecommended') }}</template></span>
        <span v-for="version in supported" :key="version" :class="TAG">{{ version }}</span>
        <span v-for="loader in server.pack?.loaders ?? []" :key="loader" :class="TAG" :style="{ color: CATALOG_LOADER_COLORS[loader] }">
          <IconLoader :name="loader" />{{ t(`catalog.loaderNames.${loader}`, loader) }}
        </span>
      </div>
    </section>

    <section v-if="server.region || server.status">
      <h3 class="mb-2 text-xs text-dimmed">{{ t('catalog.server.region') }}</h3>
      <div class="flex flex-wrap gap-1.5">
        <span v-if="server.status" class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] font-medium"
          :class="server.status.online ? 'border-success/50 bg-success/10 text-success' : 'border-error/50 bg-error/10 text-error'">
          <UIcon name="i-uil-signal-alt-3" class="size-4" aria-hidden="true" />{{ t(server.status.online ? 'catalog.server.online' : 'catalog.server.offline') }}
        </span>
        <span v-if="server.region" :class="TAG">{{ t(`catalog.server.regions.${server.region}`) }}</span>
      </div>
    </section>

    <section v-if="server.languages.length">
      <h3 class="mb-2 text-xs text-dimmed">{{ t('catalog.server.languages') }}</h3>
      <div class="flex flex-wrap gap-1.5">
        <span v-for="code in server.languages" :key="code" :class="TAG">{{ languageName(code, locale) }}</span>
      </div>
    </section>
  </div>
</template>
