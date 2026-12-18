
export interface NotificationActor {
  id: string
  name: string | null
  username: string | null
  image: string | null
}

export interface NotificationProject {
  id: string
  title: string | null
  icon: string | null
  path: string
}

export interface NotificationItem {
  id: number
  kind: string
  shareCode: string | null
  data: Record<string, unknown> | null
  read: boolean
  created: number
  actor: NotificationActor | null
  project: NotificationProject | null
}

// Adding a kind: an entry here, the matching `notifications.<kind>` string in
// every locale, and the kind itself in NotificationKind on the server.
export const NOTIFICATION_ICONS: Record<string, string> = {
  friend_request: 'i-pixelarticons-user-plus',
  friend_accepted: 'i-pixelarticons-contact',
  instance_invite: 'i-pixelarticons-package',
  instance_update: 'i-pixelarticons-refresh',
  instance_collab: 'i-pixelarticons-users',
  project_approved: 'i-pixelarticons-check-double',
  project_rejected: 'i-pixelarticons-close-box',
  project_removed: 'i-pixelarticons-trash',
  project_message: 'i-pixelarticons-scale',
  project_comment: 'i-pixelarticons-message',
  project_updated: 'i-pixelarticons-arrow-up-box',
  comment_reply: 'i-pixelarticons-reply',
  report_received: 'i-pixelarticons-flag',
  report_closed: 'i-pixelarticons-flag',
  staff_invite: 'i-pixelarticons-shield',
}

export function notificationIcon(kind: string): string {
  return NOTIFICATION_ICONS[kind] ?? 'i-pixelarticons-bell'
}

// One poll shared by every component that shows notifications, so the bell and
// the page do not each hit the endpoint on their own schedule.
export function useNotifications() {
  const items = useState<NotificationItem[]>('notifications', () => [])
  const unread = useState('notifications:unread', () => 0)
  const loaded = useState('notifications:loaded', () => false)

  const failed = useState('notifications:failed', () => false)
  const owner = useState<string | null>('notifications:owner', () => null)
  const session = useAuthSession()

  watch(() => session.value.data?.user.id, (id) => {
    if (owner.value && owner.value !== id) {
      items.value = []
      unread.value = 0
      loaded.value = failed.value = false
      owner.value = null
    }
  }, { immediate: true })

  async function refresh() {
    const id = session.value.data?.user.id
    if (!id) return
    if (owner.value !== id) {
      items.value = []
      unread.value = 0
      loaded.value = false
      owner.value = id
    }
    failed.value = false
    try {
      const res = await $fetch<{ unread: number, notifications: NotificationItem[] }>('/api/notifications')
      if (session.value.data?.user.id !== id) return
      items.value = res.notifications
      unread.value = res.unread
      loaded.value = true
    }
    catch {
      if (session.value.data?.user.id === id) failed.value = true
    }
  }

  async function markRead(ids?: number[]) {
    const viewer = owner.value
    const target = items.value.filter(n => !n.read && (!ids || ids.includes(n.id))).map(n => n.id)
    if (!target.length && (ids || !unread.value)) return

    await $fetch('/api/notifications/read', { method: 'POST', body: { ids } })
    if (owner.value !== viewer) return
    for (const item of items.value) {
      if (!ids || ids.includes(item.id)) item.read = true
    }
    unread.value = ids ? Math.max(0, unread.value - target.length) : 0
  }

  async function dismiss(id: number) {
    const viewer = owner.value
    await $fetch(`/api/notifications/${id}`, { method: 'DELETE' })
    if (owner.value !== viewer) return
    const item = items.value.find(n => n.id === id)
    if (item && !item.read) unread.value = Math.max(0, unread.value - 1)
    items.value = items.value.filter(n => n.id !== id)
  }

  return { items, unread, loaded, failed, refresh, markRead, dismiss }
}
