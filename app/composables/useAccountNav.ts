/** The account panel's sidebar and the navigation's account menu, as one list. */
export function useAccountNav() {
  const { t } = useI18n()
  const localePath = useLocalePath()
  const session = useAuthSession()
  const { unread } = useNotifications()

  const user = computed(() => session.value.data?.user as
    { username?: string | null, role?: string | null } | undefined)

  // Hidden rather than guarded: the server already answers 404 to these routes
  // while the catalog is closed, so this only avoids linking somewhere broken.
  //
  // Both shapes count for the same reason server/utils/catalog-gate.ts accepts
  // both — the value arrives as a string when the deployment sets it, and a
  // strict comparison quietly hides the whole catalog half of the menu.
  const catalogVisible = computed(() => {
    const flag: unknown = useRuntimeConfig().public.catalogPublic
    return flag === true || flag === 'true' || canModerate(user.value)
  })

  const wardrobeAccess = ref<{ canPublish: boolean }>()
  let generation = 0
  watch(() => [user.value?.username, catalogVisible.value], async () => {
    const current = ++generation
    wardrobeAccess.value = undefined
    if (import.meta.server || !user.value || !catalogVisible.value) return
    try {
      const response = await fetch('/api/catalog/decorations/wardrobe', { credentials: 'same-origin' })
      if (!response.ok) return
      const access = await response.json()
      if (current === generation) wardrobeAccess.value = { canPublish: access.canPublish === true }
    } catch {}
  }, { immediate: true })
  onScopeDispose(() => { generation++ })

  return computed<SideNavItem[]>(() =>
    accountEntries({
      signedIn: Boolean(user.value),
      username: user.value?.username,
      catalogVisible: catalogVisible.value,
      canPublishDecorations: isAdmin(user.value) || wardrobeAccess.value?.canPublish === true,
    }).map(entry => ({
      id: entry.id,
      icon: entry.icon,
      label: t(entry.label),
      to: localePath(entry.path),
      badge: entry.id === 'notifications' && unread.value ? unread.value : undefined,
    })))
}
