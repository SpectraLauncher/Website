<script setup lang="ts">
definePageMeta({ middleware: 'admin', layout: 'admin' })

const { t, locale } = useI18n()
const localePath = useLocalePath()
const toast = useToast()
const { ask } = useConfirm()
const offset = ref(0)
const deleting = ref<string | null>(null)
const { data, status, error, refresh } = await useFetch('/api/admin/creator-applications', { query: { offset } })
const date = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }))

function emailLink(email: string) {
  const recipient = encodeURIComponent(email).replace(/%40/g, '@')
  const subject = encodeURIComponent(t('creators.admin.emailSubject'))
  return `mailto:${recipient}?subject=${subject}`
}

async function copyEmail(email: string) {
  try {
    await navigator.clipboard.writeText(email)
    toast.add({ title: t('creators.admin.emailCopied'), icon: 'i-uil-check' })
  }
  catch {
    toast.add({ title: t('creators.admin.emailCopyError'), color: 'error' })
  }
}

async function removeApplication(entry: { userId: string, name: string, created: number }) {
  if (deleting.value) return
  const confirmed = await ask({
    title: t('creators.admin.deleteTitle', { name: entry.name }),
    body: t('creators.admin.deleteBody'),
    confirmLabel: t('creators.admin.delete'),
    danger: true,
  })
  if (!confirmed) return

  deleting.value = entry.userId
  try {
    const result = await $fetch(`/api/admin/creator-applications/${encodeURIComponent(entry.userId)}`, {
      method: 'DELETE',
      query: { created: entry.created },
    })
    toast.add({
      title: t(result.deleted ? 'creators.admin.deleted' : 'creators.admin.applicationChanged'),
      color: result.deleted ? 'success' : 'warning',
    })
    await refresh()
    if (offset.value > 0 && data.value?.applications.length === 0) offset.value = Math.max(0, offset.value - 25)
  }
  catch {
    toast.add({ title: t('creators.admin.deleteError'), color: 'error' })
  }
  finally {
    deleting.value = null
  }
}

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
        <div class="flex flex-wrap gap-2 pt-2">
          <UButton :to="{ path: localePath('/admin/creator-messages'), query: { creator: entry.userId } }" size="sm" icon="i-uil-message" :label="t('creators.messages.write')" />
          <UButton :to="emailLink(entry.email)" external size="sm" variant="soft" icon="i-uil-envelope" :label="t('creators.admin.email')" />
          <UButton size="sm" color="neutral" variant="ghost" icon="i-uil-copy" :label="t('creators.admin.copyEmail')" @click="copyEmail(entry.email)" />
          <UButton size="sm" color="error" variant="ghost" icon="i-uil-trash-alt" :label="t('creators.admin.delete')" :loading="deleting === entry.userId" :disabled="deleting !== null" @click="removeApplication(entry)" />
        </div>
      </article>
    </UiPanel>
    <p v-else-if="status === 'success'" class="text-sm text-muted">{{ t('creators.admin.empty') }}</p>
    <div class="flex flex-wrap gap-2">
      <UButton v-if="error" variant="outline" :label="t('workspace.retry')" @click="refresh()" />
      <UButton v-if="offset" variant="outline" :disabled="status === 'pending' || deleting !== null" :label="t('creators.admin.previous')" @click="offset = Math.max(0, offset - 25)" />
      <UButton v-if="data?.nextOffset != null" variant="outline" :disabled="status === 'pending' || deleting !== null" :label="t('creators.admin.next')" @click="offset = data?.nextOffset ?? offset" />
    </div>
  </div>
</template>
