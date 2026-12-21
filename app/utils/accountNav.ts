// One list behind both the account panel's sidebar and the navigation's account
// menu. They drifted apart twice before this existed: the menu gained "My
// reports" and the panel did not, and /library reached the menu a release later
// than the page.
//
// To add an entry: a line in ACCOUNT_ENTRIES, a key under nav.account, and — if
// the page belongs to the catalog — `catalog: true`, which hides it while the
// catalog is closed to everyone but the admin.
export interface AccountEntry {
  id: string
  icon: string
  /** An i18n key, resolved by the caller. */
  label: string
  /** A function when the address is built from the username. */
  path: string | ((username: string) => string)
  group?: string
  catalog?: boolean
  creator?: boolean
}

export const ACCOUNT_ENTRIES: AccountEntry[] = [
  { id: 'profile', icon: 'i-uil-user', label: 'nav.account.profile', path: name => `/u/${name}` },
  { group: 'workspace.dashboard', id: 'overview', icon: 'i-uil-apps', label: 'workspace.overview', path: '/dashboard', catalog: true },
  { group: 'workspace.dashboard', id: 'notifications', icon: 'i-uil-bell', label: 'nav.account.notifications', path: '/dashboard/notifications' },
  { group: 'workspace.dashboard', id: 'messages', icon: 'i-uil-envelope', label: 'nav.account.messages', path: '/dashboard/messages' },
  { group: 'workspace.dashboard', id: 'decorations', icon: 'i-uil-bag-alt', label: 'workspace.wardrobe', path: '/dashboard/decorations', catalog: true },
  { group: 'workspace.dashboard', id: 'collections', icon: 'i-uil-bookmark', label: 'nav.account.collections', path: '/dashboard/collections', catalog: true },
  { group: 'workspace.dashboard', id: 'reports', icon: 'i-uil-exclamation-octagon', label: 'reports.mine', path: '/dashboard/reports', catalog: true },
  { group: 'workspace.creator', id: 'projects', icon: 'i-uil-package', label: 'nav.account.projects', path: '/dashboard/projects', catalog: true },
  { group: 'workspace.creator', id: 'organizations', icon: 'i-uil-users-alt', label: 'nav.account.organizations', path: '/dashboard/organizations', catalog: true },
  { group: 'workspace.creator', id: 'analytics', icon: 'i-uil-chart-line', label: 'nav.account.analytics', path: '/dashboard/analytics', catalog: true },
  { group: 'workspace.creator', id: 'creator', icon: 'i-uil-upload', label: 'nav.account.creator', path: '/dashboard/publish-decoration', catalog: true, creator: true },
  { group: 'workspace.account', id: 'verification', icon: 'i-uil-check-circle', label: 'verification.title', path: '/dashboard/verification', catalog: true },
  { group: 'workspace.account', id: 'settings', icon: 'i-uil-setting', label: 'nav.account.settings', path: '/dashboard/settings' },
]

export interface AccountViewer {
  signedIn: boolean
  username?: string | null
  /** Whether catalog routes answer for this viewer. See server/utils/catalog-gate.ts. */
  catalogVisible: boolean
  canPublishDecorations?: boolean
}

/**
 * The entries a given viewer should see, each with its address resolved.
 *
 * Only the profile entry is built from a username, and an account can be signed
 * in without having picked one — dropping the whole panel over that is what
 * emptied the account menu once already.
 */
export function accountEntries(viewer: AccountViewer): Array<AccountEntry & { path: string }> {
  if (!viewer.signedIn) return []

  const name = viewer.username

  return ACCOUNT_ENTRIES
    .filter(entry => typeof entry.path === 'string' || Boolean(name))
    .filter(entry => !entry.catalog || viewer.catalogVisible)
    .filter(entry => !entry.creator || viewer.canPublishDecorations)
    .map(entry => ({
      ...entry,
      path: typeof entry.path === 'function' ? entry.path(name!) : entry.path,
    }))
}
