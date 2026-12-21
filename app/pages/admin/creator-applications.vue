<script setup lang="ts">
definePageMeta({ middleware: 'admin', layout: 'admin' })

const { t, locale } = useI18n()
const offset = ref(0)
const { data, status, error, refresh } = await useFetch('/api/admin/creator-applications', { query: { offset } })
const date = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }))

useSeoMeta({ title: () => t('creators.admin.title'), robots: 'noindex' })
</script>

<template>
  <div class="min-w-0 space-y-4">
    <UiPageHeader :title="t('creators.admin.title')" :description="t('creators.admin.description')" />
    <UAlert v-if="error" color="error" :description="t('workspace.loadError')" />
    <UiPanel v-else-if="data?.applications.length" class="divide-y divide-panel-line">
      <article v-for="entry in data.applications" :key="entry.userId" class="min-w-0 space-y-2 p-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="font-semibold text-highlighted">{{ entry.name }}</h2>
          <time :datetime="new Date(entry.created).toISOString()" class="text-xs text-muted">{{ date.format(entry.created) }}</time>
        </div>
        <p class="break-all text-sm text-muted">{{ entry.email }}</p>
        <a :href="entry.projectUrl" target="_blank" rel="noopener noreferrer" class="break-all text-sm text-primary hover:underline">{{ entry.projectUrl }}</a>
        <p v-if="entry.note" class="whitespace-pre-wrap break-words text-sm/relaxed">{{ entry.note }}</p>
      </article>
    </UiPanel>
    <p v-else-if="status === 'success'" class="text-sm text-muted">{{ t('creators.admin.empty') }}</p>
    <div class="flex flex-wrap gap-2">
      <UButton v-if="error" variant="outline" :label="t('workspace.retry')" @click="refresh()" />
      <UButton v-if="offset" variant="outline" :disabled="status === 'pending'" :label="t('creators.admin.previous')" @click="offset = Math.max(0, offset - 25)" />
      <UButton v-if="data?.nextOffset != null" variant="outline" :disabled="status === 'pending'" :label="t('creators.admin.next')" @click="offset = data?.nextOffset ?? offset" />
    </div>
  </div>
</template>
