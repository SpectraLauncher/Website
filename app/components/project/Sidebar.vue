<script setup lang="ts">
import type { CatalogProjectData } from '~/types/catalog'
import { compatibilityRanges } from '~~/shared/utils/game-version-groups'

// The five cards Modrinth puts beside a project, in the same order and for the
// same reason: compatibility is the first question, links are the second, and
// the rest is what somebody checks before trusting a download.
const props = defineProps<{
  project: CatalogProjectData
  members?: Array<{ userId: string, username: string | null, name: string | null, image: string | null }>
}>()

const { t } = useI18n()
const localePath = useLocalePath()

const gameBadges = computed(() => compatibilityRanges(props.project.gameVersions))
const environments = computed(() => props.project.environment?.includes('client') && props.project.environment.includes('server')
  ? [{ key: 'both', icons: ['i-uil-desktop', 'i-uil-server'] }]
  : (props.project.environment ?? []).map(key => ({ key, icons: [key === 'server' ? 'i-uil-server' : 'i-uil-desktop'] })))
const licenseLink = computed(() => safeUrl(props.project.licenseUrl)
  ?? (props.project.license && isLicense(props.project.license) && !['other', 'ARR'].includes(props.project.license)
    ? `https://spdx.org/licenses/${props.project.license}.html` : null))

const latest = computed(() => props.project.versions[0] ?? null)
const packFormat = computed(() => latest.value?.meta?.packFormat)

const launcher = computed(() => (latest.value ? launcherRequirement(latest.value.meta) : null))

const hasCompatibility = computed(() => !props.project.server && (
  props.project.gameVersions.length || props.project.loaders.length
  || props.project.environment?.length || packFormat.value || launcher.value))

const links = computed(() => Object.entries(props.project.links ?? {}).filter(([, url]) => url))

const access = computed(() =>
  (props.project.type === 'addon' && latest.value ? addonAccess(latest.value.meta) : null))

const owner = computed(() => props.project.owner)
</script>

<template>
  <aside class="space-y-4">
    <div
      v-if="hasCompatibility"
      class="rounded-2xl border border-panel-line bg-panel p-5"
    >
      <h2 class="mb-3 text-sm font-semibold">{{ t('catalog.compatibility') }}</h2>

      <div v-if="launcher" class="mb-3">
        <p class="mb-1.5 text-xs text-dimmed">{{ t('catalog.launcherVersion') }}</p>
        <ProjectLauncherRange :meta="latest?.meta" />
      </div>

      <div v-if="project.gameVersions.length" class="mb-3">
        <p class="mb-1.5 text-xs text-dimmed">{{ t('catalog.gameVersions') }}</p>
        <div class="flex flex-wrap gap-1.5">
          <UBadge
            v-for="version in gameBadges"
            :key="version"
            size="md"
            variant="subtle"
            color="neutral"
            class="px-2 py-1 text-[13px] tabular-nums"
            :label="version"
          />
        </div>
      </div>

      <div v-if="project.loaders.length" class="mb-3">
        <p class="mb-1.5 text-xs text-dimmed">{{ t('catalog.loaders') }}</p>
        <div class="flex flex-wrap gap-1.5">
          <UBadge
            v-for="loader in project.loaders"
            :key="loader"
            size="md"
            variant="subtle"
            color="neutral"
            class="gap-1.5 px-2 py-1 text-[13px]"
            :style="{ color: CATALOG_LOADER_COLORS[loader] }"
          >
            <IconLoader :name="loader" />{{ t(`catalog.loaderNames.${loader}`, loader) }}
          </UBadge>
        </div>
      </div>

      <div v-if="project.environment?.length" class="mb-3">
        <p class="mb-1.5 text-xs text-dimmed">{{ t('catalog.environment') }}</p>
        <div class="flex flex-wrap gap-1.5">
          <UBadge
            v-for="side in environments"
            :key="side.key"
            size="md"
            variant="subtle"
            color="neutral"
            class="gap-1.5 px-2 py-1 text-[13px]"
          >
            <UIcon v-for="icon in side.icons" :key="icon" :name="icon" class="size-4" aria-hidden="true" />
            {{ t(side.key === 'both' ? 'catalog.projectActions.bothEnvironments' : `catalog.environments.${side.key}`) }}
          </UBadge>
        </div>
      </div>

      <div v-if="packFormat" class="flex justify-between gap-4 text-sm">
        <span class="text-dimmed">pack_format</span>
        <span class="font-mono">{{ packFormat }}</span>
      </div>
    </div>

    <div v-if="access" class="rounded-2xl border border-panel-line bg-panel p-5">
      <h2 class="mb-3 text-sm font-semibold">{{ t('catalog.addonAccess.title') }}</h2>
      <ul v-if="access.permissions.length || access.hosts.length || access.folders.length" class="space-y-1.5 text-sm">
        <li v-for="permission in access.permissions" :key="permission" class="flex items-start gap-2">
          <UIcon name="i-uil-lock" class="mt-0.5 size-3.5 shrink-0 text-dimmed" />
          {{ t(`catalog.addonAccess.permissions.${permissionKey(permission)}`) }}
        </li>
        <li v-for="host in access.hosts" :key="host" class="flex items-start gap-2">
          <UIcon name="i-uil-globe" class="mt-0.5 size-3.5 shrink-0 text-dimmed" />
          <span>{{ t('catalog.addonAccess.network') }} <span class="font-mono">{{ host }}</span></span>
        </li>
        <li v-for="entry in access.folders" :key="`${entry.folder}:${entry.write}`" class="flex items-start gap-2">
          <UIcon name="i-uil-folder" class="mt-0.5 size-3.5 shrink-0 text-dimmed" />
          <span>{{ t(entry.write ? 'catalog.addonAccess.filesWrite' : 'catalog.addonAccess.filesRead') }} <span class="font-mono">{{ entry.folder }}</span></span>
        </li>
      </ul>
      <p v-else class="text-sm text-muted">{{ t('catalog.addonAccess.none') }}</p>
      <p v-if="access.runsCode" class="mt-3 text-xs text-dimmed">{{ t('catalog.addonAccess.runsCode') }}</p>
    </div>

    <div v-if="links.length" class="rounded-2xl border border-panel-line bg-panel p-5">
      <h2 class="mb-3 text-sm font-semibold">{{ t('catalog.links') }}</h2>
      <ul class="space-y-2 text-sm">
        <li v-for="[name, url] in links" :key="name">
          <a
            :href="url"
            target="_blank"
            rel="nofollow ugc noopener noreferrer"
            class="inline-flex items-center gap-1.5 text-primary hover:underline"
          >
            <UIcon name="i-uil-external-link-alt" class="size-3.5 shrink-0" />
            {{ t(`links.${name}`) }}
          </a>
        </li>
      </ul>
    </div>

    <div
      v-if="project.categories.length"
      class="rounded-2xl border border-panel-line bg-panel p-5"
    >
      <h2 class="mb-3 text-sm font-semibold">{{ t('catalog.categories') }}</h2>
      <div class="flex flex-wrap gap-1">
        <UBadge
          v-for="category in project.categories"
          :key="category"
          size="md"
          variant="subtle"
          color="neutral"
          class="px-2 py-1 text-[13px]"
          :label="t(`catalog.categoryNames.${category}`)"
        />
      </div>
    </div>

    <div
      v-if="owner || members?.length"
      class="rounded-2xl border border-panel-line bg-panel p-5"
    >
      <h2 class="mb-3 text-sm font-semibold">{{ t(project.type === 'server' ? 'catalog.publisher' : 'catalog.creators') }}</h2>
      <ul class="space-y-2">
        <li v-if="owner?.slug">
          <NuxtLink
            :to="localePath(owner.kind === 'organization' ? `/org/${owner.slug}` : `/u/${owner.slug}`)"
            class="flex items-center gap-2.5 transition-colors hover:text-highlighted"
          >
            <span class="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-raised-line bg-raised">
              <img v-if="owner.image" :src="owner.image" alt="" class="size-full object-cover">
              <UIcon
                v-else
                :name="owner.kind === 'organization' ? 'i-uil-users-alt' : 'i-uil-user'"
                class="size-3.5 text-dimmed"
              />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm">{{ owner.name || owner.slug }}</span>
              <span v-if="project.type !== 'server' || owner.kind === 'organization'" class="block text-xs text-dimmed">
                {{ owner.kind === 'organization' ? t('catalog.organization') : t('catalog.owner') }}
              </span>
            </span>
          </NuxtLink>
        </li>

        <li v-for="member in members ?? []" :key="member.userId">
          <NuxtLink
            :to="member.username ? localePath(`/u/${member.username}`) : ''"
            class="flex items-center gap-2.5 transition-colors hover:text-highlighted"
          >
            <span class="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-raised-line bg-raised">
              <img v-if="member.image" :src="member.image" alt="" class="size-full object-cover">
              <UIcon v-else name="i-uil-user" class="size-3.5 text-dimmed" />
            </span>
            <span class="min-w-0 flex-1 truncate text-sm">
              {{ member.username || member.name || '—' }}
            </span>
          </NuxtLink>
        </li>
      </ul>
    </div>

    <div class="rounded-2xl border border-panel-line bg-panel p-5">
      <h2 class="mb-3 text-sm font-semibold">{{ t('catalog.details') }}</h2>
      <dl class="space-y-2 text-sm">
        <div v-if="project.license" class="flex justify-between gap-4">
          <dt class="flex items-center gap-2 text-dimmed"><UIcon name="i-uil-balance-scale" />{{ t('catalog.license') }}</dt>
          <dd class="text-right">
            <a
              v-if="licenseLink"
              :href="licenseLink"
              target="_blank"
              rel="nofollow ugc noopener noreferrer"
              class="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >{{ project.license }} <UIcon name="i-uil-external-link-alt" class="size-3" /></a>
            <template v-else>{{ project.license }}</template>
          </dd>
        </div>
        <div v-if="project.published" class="flex justify-between gap-3">
          <dt class="flex items-center gap-2 text-dimmed"><UIcon name="i-uil-calendar-alt" />{{ t('catalog.created') }}</dt>
          <dd class="text-right"><UiRelativeTime :at="project.published" /></dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="flex items-center gap-2 text-dimmed"><UIcon name="i-uil-clock" />{{ t('catalog.updated') }}</dt>
          <dd class="text-right"><UiRelativeTime :at="project.updated" /></dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="flex items-center gap-2 text-dimmed"><UIcon name="i-uil-tag" />{{ t('catalog.projectId') }}</dt>
          <dd class="font-mono text-xs">{{ project.id }}</dd>
        </div>
      </dl>
    </div>
    <ProjectInsights :project-id="project.id" :links="project.links" :files="hasVersions(project.type)" />
  </aside>
</template>
