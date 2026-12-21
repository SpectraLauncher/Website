<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })

const route = useRoute()
const localePath = useLocalePath()
const { t, locale } = useI18n()
const recipient = computed(() => typeof route.query.creator === 'string' ? route.query.creator : '')
const cursors = ref<number[]>([])
const before = computed(() => cursors.value.at(-1))
const { data, status, error, refresh } = useFetch('/api/admin/creator-messages', { query: { before }, server: false })
const date = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }))

watch(recipient, (next, previous) => {
  if (next || !previous) return
  if (cursors.value.length) cursors.value = []
  else void refresh()
})

useSeoMeta({ title: () => t('creators.messages.adminTitle'), robots: 'noindex' })
</script>

<template>
  <div class="space-y-4">
    <UiPageHeader :title="t('creators.messages.adminTitle')" />
    <template v-if="recipient">
      <UButton :to="localePath('/admin/creator-messages')" size="sm" variant="ghost" icon="i-uil-arrow-left" :label="t('creators.messages.all')" />
      <CreatorsConversation :key="recipient" :endpoint="`/api/admin/creator-messages/${encodeURIComponent(recipient)}`" staff />
    </template>
    <template v-else>
      <UAlert v-if="error" color="error" :description="t('workspace.loadError')" />
      <USkeleton v-else-if="status === 'pending' || status === 'idle'" class="h-24" />
      <UiPanel v-else-if="data?.conversations.length" class="divide-y divide-panel-line">
        <NuxtLink
          v-for="row in data.conversations" :key="row.userId"
          :to="{ path: localePath('/admin/creator-messages'), query: { creator: row.userId } }"
          class="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-elevated"
        >
          <span class="min-w-0 wrap-anywhere font-semibold text-highlighted">{{ row.name }}</span>
          <span class="text-sm text-muted">
            {{ t(row.fromStaff ? 'creators.messages.team' : 'creators.messages.creatorReply') }} · {{ date.format(row.created) }}
          </span>
        </NuxtLink>
      </UiPanel>
      <p v-else class="text-sm text-muted">{{ t('creators.messages.adminEmpty') }}</p>
      <div class="flex flex-wrap gap-2">
        <UButton v-if="error" variant="outline" :label="t('workspace.retry')" @click="refresh()" />
        <UButton v-if="cursors.length" variant="outline" :disabled="status === 'pending'" :label="t('creators.admin.previous')" @click="cursors = cursors.slice(0, -1)" />
        <UButton v-if="data?.before" variant="outline" :disabled="status === 'pending'" :label="t('creators.admin.next')" @click="data?.before && (cursors = [...cursors, data.before])" />
      </div>
    </template>
  </div>
</template>
