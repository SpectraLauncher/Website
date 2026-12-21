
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
  friend_request: 'i-uil-user-plus',
  friend_accepted: 'i-uil-postcard',
  instance_invite: 'i-uil-package',
  instance_update: 'i-uil-sync',
  instance_collab: 'i-uil-users-alt',
  project_approved: 'i-uil-check-circle',
  project_rejected: 'i-uil-times-square',
  project_removed: 'i-uil-trash-alt',
  project_transferred: 'i-uil-exchange',
  project_message: 'i-uil-balance-scale',
  project_comment: 'i-uil-comment',
  project_updated: 'i-uil-arrow-circle-up',
  comment_reply: 'i-uil-corner-up-left',
  report_received: 'i-uil-exclamation-octagon',
  report_closed: 'i-uil-exclamation-octagon',
  staff_invite: 'i-uil-shield',
  creator_message: 'i-uil-envelope',
  creator_reply: 'i-uil-envelope',
}

export function notificationIcon(kind: string): string {
  return NOTIFICATION_ICONS[kind] ?? 'i-uil-bell'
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
