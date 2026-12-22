<script setup lang="ts">
import { notificationIcon } from '~/composables/useNotifications'

const props = defineProps<{ compact?: boolean }>()
const { t, locale } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()
const { items, unread, loaded, failed, refresh, markRead, dismiss } = useNotifications()
const link = resolveComponent('NuxtLink')
const unreadOnly = ref(false)
const busy = ref(false)
const problem = ref(false)
const rows = computed(() => props.compact ? items.value.slice(0, 3)
  : unreadOnly.value ? items.value.filter(n => !n.read) : items.value)

function target(item: NotificationItem) {
  if (item.kind === 'creator_message') return localePath('/dashboard/messages')
  if (item.kind === 'creator_reply' && isAdmin(session.value.data?.user as { role?: string } | undefined)) {
    const creator = item.data?.creatorId
    if (typeof creator === 'string') return localePath({ path: '/admin/creator-messages', query: { creator } })
  }
  if (item.kind === 'friend_request') return localePath('/dashboard/settings?tab=friends')
  if (item.kind === 'staff_invite') return localePath('/dashboard/notifications')
  if (item.kind === 'report_received' && canModerate(session.value.data?.user as { role?: string } | undefined)) {
    return localePath('/admin?tab=queue&filter=reports')
  }
  const versionId = item.data?.versionId
  if (item.kind === 'project_updated' && item.project && !item.project.path.startsWith('/decorations/') && isPublicId(versionId)) {
    return localePath(`${item.project.path}/version/${versionId}`)
  }
  if (item.project) return localePath(item.project.path)
  if (item.actor?.username) return localePath(`/u/${item.actor.username}`)
}

function message(item: NotificationItem) {
  return t(`notifications.${item.kind}`, {
    actor: item.actor?.name || item.actor?.username || t('notifications.someone'),
    project: item.project?.title ?? '',
    version: item.data?.version ?? '',
  })
}

async function update(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  problem.value = false
  try { await action() }
  catch { problem.value = true }
  finally { busy.value = false }
}
</script>

<template>
  <section class="workspace-panel">
    <div v-if="compact" class="workspace-row mb-1">
      <h2>{{ t('workspace.recent') }}</h2>
      <NuxtLink :to="localePath('/dashboard/notifications')" class="workspace-link">
        {{ t('workspace.all') }} <UIcon name="i-uil-arrow-right" class="size-4" />
      </NuxtLink>
    </div>
    <div v-else class="workspace-row mb-1">
      <div class="workspace-tabs">
        <button type="button" :aria-pressed="!unreadOnly" @click="unreadOnly = false">{{ t('workspace.everything') }}</button>
        <button type="button" :aria-pressed="unreadOnly" @click="unreadOnly = true">{{ t('workspace.unread') }} ({{ unread }})</button>
      </div>
      <UButton v-if="unread" color="neutral" variant="subtle" icon="i-uil-check-circle" :label="t('notifications.markAll')" :disabled="busy" @click="update(() => markRead())" />
    </div>
    <p v-if="problem" role="alert" class="mt-4 text-sm text-error">{{ t('workspace.updateError') }}</p>
    <div v-if="failed" role="alert" class="workspace-row mt-4 text-sm">
      {{ t('workspace.loadError') }}
      <UButton :label="t('workspace.retry')" color="neutral" @click="refresh()" />
    </div>
    <USkeleton v-else-if="!loaded" class="mt-4 h-20 w-full" />
    <ul v-if="loaded && rows.length">
      <li v-for="item in rows" :key="item.id" class="workspace-entry">
        <component
          :is="target(item) ? link : item.read ? 'div' : 'button'"
          :to="target(item)"
          class="notification"
          @click="!item.read && update(() => markRead([item.id]))"
        >
          <span class="workspace-symbol" :class="{ accepted: item.kind.endsWith('_approved') || item.kind.endsWith('_accepted'), invite: item.kind.includes('invite') }">
            <UIcon :name="notificationIcon(item.kind)" class="size-5" />
          </span>
          <span class="min-w-0 flex-1 wrap-anywhere">
            <span class="block" :class="item.read ? 'text-muted' : 'font-semibold text-highlighted'">{{ message(item) }}</span>
            <time class="mt-1 block text-sm text-dimmed" :datetime="new Date(item.created).toISOString()">{{ new Date(item.created).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) }}</time>
          </span>
          <span v-if="!item.read" class="size-2 shrink-0 rounded-full bg-primary"><span class="sr-only">{{ t('workspace.unread') }}</span></span>
          <UIcon v-if="compact && target(item)" name="i-uil-angle-right" class="size-4 shrink-0 text-dimmed" />
        </component>
        <UButton v-if="!compact" variant="ghost" color="neutral" icon="i-uil-times" :aria-label="t('notifications.dismiss')" :disabled="busy" @click="update(() => dismiss(item.id))" />
      </li>
    </ul>
    <p v-else-if="loaded && !failed" class="py-8 text-center text-sm text-dimmed">{{ t(unreadOnly ? 'workspace.caughtUp' : 'notifications.empty') }}</p>
  </section>
</template>

<style scoped>
.notification { flex: 1; min-width: 0; display: flex; align-items: center; gap: 16px; text-align: left; font-size: .9375rem; }
:is(button,a).notification { cursor: pointer; }
:is(button,a).notification:hover > span:nth-child(2) > span { color: var(--workspace-link); }
.accepted { color: #77e1ad; }
.invite { color: #bcabff; }
@media (max-width: 640px) { .notification { gap: 10px; font-size: .875rem; } time { font-size: .8125rem; } }
</style>
