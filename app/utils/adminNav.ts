import { atLeast, type StaffRole } from '~~/shared/utils/staff-roles'

export interface AdminNavEntry {
  id: string
  icon: string
  label: string
  group: string
  /** Absent for a section that lives as a tab on /admin itself. */
  to?: string
  /** The lowest role the section is offered to. */
  need: StaffRole
}

/**
 * Every section of the panel, in one list.
 *
 * The layout draws it and /admin switches tabs with it, so a section is a line
 * here and nothing else has to be told. Leaving an entry out is not what
 * protects it — every route checks again — it is what stops the panel offering
 * a moderator a door that answers 404.
 *
 * To add a section: one entry here, plus its page (with `to`) or a branch in
 * the body of /admin.
 */
export const ADMIN_NAV: readonly AdminNavEntry[] = [
  { id: 'overview', icon: 'i-uil-apps', label: 'workspace.staff.overview', group: 'workspace.staff.Administration', need: 'admin' },
  { id: 'queue', icon: 'i-uil-list-ul', label: 'workspace.staff.queue', group: 'workspace.staff.Administration', need: 'moderator' },
  { id: 'users', icon: 'i-uil-users-alt', label: 'workspace.staff.users', group: 'workspace.staff.Administration', need: 'admin' },
  { id: 'catalog', icon: 'i-uil-package', label: 'workspace.staff.catalog', group: 'workspace.staff.Content', to: '/admin/catalog', need: 'moderator' },
  { id: 'creator-applications', icon: 'i-uil-users-alt', label: 'creators.admin.title', group: 'workspace.staff.Content', to: '/admin/creator-applications', need: 'admin' },
  { id: 'creator-messages', icon: 'i-uil-envelope', label: 'creators.messages.adminTitle', group: 'workspace.staff.Content', to: '/admin/creator-messages', need: 'admin' },
  { id: 'verification', icon: 'i-uil-check-circle', label: 'workspace.staff.verification', group: 'workspace.staff.Content', to: '/admin/verification', need: 'moderator' },
  { id: 'decorations', icon: 'i-uil-star', label: 'workspace.staff.decorations', group: 'workspace.staff.Content', to: '/admin/decorations', need: 'admin' },
  { id: 'shares', icon: 'i-uil-archive', label: 'workspace.staff.shares', group: 'workspace.staff.Content', need: 'admin' },
  { id: 'posts', icon: 'i-uil-newspaper', label: 'workspace.staff.posts', group: 'workspace.staff.Content', to: '/admin/posts', need: 'admin' },
  { id: 'newsletter', icon: 'i-uil-envelope', label: 'workspace.staff.newsletter', group: 'workspace.staff.Content', to: '/admin/posts?kind=newsletter', need: 'admin' },
  { id: 'telemetry', icon: 'i-uil-chart-bar', label: 'workspace.staff.telemetry', group: 'workspace.staff.Platform', need: 'admin' },
  { id: 'crash-reports', icon: 'i-uil-exclamation-triangle', label: 'workspace.staff.crashReports', group: 'workspace.staff.Platform', to: '/admin/crash-reports', need: 'admin' },
  { id: 'mod-sides', icon: 'i-uil-server', label: 'workspace.staff.modSides', group: 'workspace.staff.Platform', to: '/admin/mod-sides', need: 'admin' },
  { id: 'audit', icon: 'i-uil-list-ul', label: 'workspace.staff.audit', group: 'workspace.staff.Platform', to: '/admin/audit', need: 'admin' },
  { id: 'badges', icon: 'i-uil-trophy', label: 'workspace.staff.badges', group: 'workspace.staff.Platform', need: 'admin' },
  { id: 'discord', icon: 'i-simple-icons-discord', label: 'workspace.staff.discord', group: 'workspace.staff.Platform', need: 'admin' },
  { id: 'settings', icon: 'i-uil-sliders-v', label: 'workspace.staff.settings', group: 'workspace.staff.Platform', to: '/admin/settings', need: 'admin' },
]

/** Which entry a path belongs to, so no page has to name itself twice. */
export function adminNavCurrent(path: string, query: Record<string, unknown> = {}): string {
  const here = path.replace(/\/$/, '')
  if (here.endsWith('/admin')) return typeof query.tab === 'string' ? query.tab : 'overview'

  // /admin/posts serves both kinds; ?kind is what tells them apart.
  if (here.endsWith('/admin/review')) return query.from === 'inbox' ? 'queue' : 'catalog'

  if (here.endsWith('/admin/posts')) {
    return query.kind === 'newsletter' ? 'newsletter' : 'posts'
  }

  return ADMIN_NAV.find(entry => entry.to && here.endsWith(entry.to.split('?')[0]!))?.id ?? ''
}

export function adminTab(role: string | null, requested: unknown): string {
  const available = ADMIN_NAV.filter(item => !item.to && atLeast({ role }, item.need))
  return (available.find(item => item.id === requested) ?? available[0])?.id ?? ''
}
