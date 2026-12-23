<script setup lang="ts">
import type { ProjectInsights } from '~~/shared/utils/project-insights'

const props = defineProps<{ projectId: string, links: Record<string, string>, files: boolean }>()
const { t, locale } = useI18n()
const { data, status } = useLazyFetch<ProjectInsights>(() => `/api/catalog/project/${encodeURIComponent(props.projectId)}/insights`, { server: false })
const count = (value: number) => new Intl.NumberFormat(locale.value).format(value)
const repositoryLink = computed(() => data.value?.repository?.url ?? safeUrl(props.links.source ?? props.links.github))
const discordLink = computed(() => data.value?.discord?.url ?? safeUrl(props.links.discord))
const repoStats = computed(() => {
  const repo = data.value?.repository
  if (!repo) return []
  return [
    { key: 'stars', value: repo.stars, icon: 'i-uil-star' },
    { key: 'issues', value: repo.issues, icon: 'i-uil-exclamation-triangle' },
    { key: 'pulls', value: repo.pulls, icon: 'i-uil-code-branch' },
    { key: 'forks', value: repo.forks, icon: 'i-uil-share-alt' },
  ].filter(item => item.value !== null)
})
const securityIcons = { passed: 'i-uil-shield-check', warning: 'i-uil-exclamation-triangle', malware: 'i-uil-shield-exclamation', not_checked: 'i-uil-shield-question' }
const securityColors = { passed: 'success', warning: 'warning', malware: 'error', not_checked: 'neutral' } as const
const pending = computed(() => status.value === 'pending' || status.value === 'idle')
</script>

<template>
  <div v-if="repositoryLink" class="rounded-2xl border border-panel-line bg-panel p-5">
    <h2 class="mb-3 text-sm font-semibold">
      <a :href="repositoryLink" target="_blank" rel="nofollow ugc noopener noreferrer"
        class="inline-flex items-center gap-2 text-highlighted hover:text-primary">
        {{ t('catalog.insights.repository') }} <UIcon name="i-uil-external-link-alt" class="size-3.5" />
      </a>
    </h2>
    <ul v-if="repoStats.length" class="space-y-2 text-sm text-muted">
      <li v-for="item in repoStats" :key="item.key" class="flex items-center gap-2">
        <UIcon :name="item.icon" class="size-4 shrink-0" aria-hidden="true" />
        <span>{{ t(`catalog.insights.${item.key}`, { count: count(item.value!) }) }}</span>
      </li>
    </ul>
    <p v-else class="text-sm text-dimmed">{{ t(pending ? 'catalog.insights.loading' : 'catalog.insights.unavailable') }}</p>
  </div>

  <div v-if="discordLink" class="rounded-2xl border border-panel-line bg-panel p-5">
    <h2 class="mb-3 text-sm font-semibold">Discord</h2>
    <div class="flex gap-3">
      <ul class="min-w-0 flex-1 space-y-2 text-sm text-muted">
        <li>
          <a :href="discordLink" target="_blank" rel="nofollow ugc noopener noreferrer"
            class="flex items-center gap-2 text-primary hover:underline">
            <UIcon name="i-simple-icons-discord" class="size-4 shrink-0" />
            <span class="min-w-0 break-words">{{ data?.discord?.name || t('catalog.insights.discordJoin') }}</span>
            <UIcon name="i-uil-external-link-alt" class="size-3.5 shrink-0" />
          </a>
        </li>
        <li v-if="data?.discord?.description" class="flex gap-2">
          <UIcon name="i-uil-info-circle" class="mt-0.5 size-4 shrink-0" />
          <span class="min-w-0 break-words">{{ data.discord.description }}</span>
        </li>
        <li v-if="data?.discord?.members != null" class="flex items-center gap-2">
          <UIcon name="i-uil-users-alt" class="size-4 shrink-0" />
          {{ t('catalog.insights.discordMembers', { count: count(data.discord.members) }) }}
        </li>
        <li v-if="data?.discord?.online != null" class="flex items-center gap-2">
          <UIcon name="i-uil-circle" class="size-4 shrink-0 text-success" />
          {{ t('catalog.insights.discordOnline', { count: count(data.discord.online) }) }}
        </li>
        <li v-if="!data?.discord?.name" class="text-dimmed">{{ t(pending ? 'catalog.insights.loading' : 'catalog.insights.unavailable') }}</li>
      </ul>
      <img v-if="data?.discord?.icon" :src="data.discord.icon" alt="" width="40" height="40" class="size-10 rounded-lg" loading="lazy">
    </div>
  </div>

  <div v-if="files" class="rounded-2xl border border-panel-line bg-panel p-5">
    <h2 class="mb-3 text-sm font-semibold">ModGrade</h2>
    <ul v-if="data?.modgrade" class="space-y-2 text-sm text-muted">
      <li v-if="data.modgrade.title" class="flex items-center gap-2">
        <UIcon name="i-uil-package" class="size-4 shrink-0" />
        {{ t('catalog.insights.scannedProject', { name: data.modgrade.title }) }}
      </li>
      <li>
        <UBadge
          variant="subtle"
          class="whitespace-normal"
          :color="securityColors[data.modgrade.security]"
          :icon="securityIcons[data.modgrade.security]"
          :label="t(`catalog.insights.security.${data.modgrade.security}`)"
        />
      </li>
      <li v-if="data.modgrade.checked != null && data.modgrade.latest != null" class="flex items-center gap-2">
        <UIcon name="i-uil-file-check-alt" class="size-4 shrink-0" />
        {{ t('catalog.insights.filesChecked', { checked: count(data.modgrade.checked), total: count(data.modgrade.latest) }) }}
      </li>
      <li v-if="data.modgrade.checkedAt != null" class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <UIcon name="i-uil-clock" class="size-4 shrink-0" />
        <span>{{ t('catalog.insights.lastChecked') }}</span><UiRelativeTime :at="data.modgrade.checkedAt" />
      </li>
      <li>
        <a :href="data.modgrade.url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 text-primary hover:underline">
          <UIcon name="i-uil-external-link-alt" class="size-4" />{{ t('catalog.insights.viewModgrade') }}
        </a>
      </li>
    </ul>
    <p v-else class="flex gap-2 text-sm text-muted"><UIcon name="i-uil-info-circle" class="size-4 shrink-0" />
      {{ t(pending ? 'catalog.insights.loading' : 'catalog.insights.noModgrade') }}
    </p>
  </div>
</template>
