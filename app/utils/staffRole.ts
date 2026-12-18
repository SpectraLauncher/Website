import type { ConfirmRequest } from '~/composables/useConfirm'
import { staffRolesGrantedBy, staffRank } from '../../shared/utils/staff-roles'

export interface RoleTarget {
  id: string
  username?: string | null
  name?: string | null
  email?: string | null
  role: string | null
}

export const ROLE_CHOICES = [
  { label: 'No role', value: 'none' },
  { label: 'moderator', value: 'moderator' },
  { label: 'admin', value: 'admin' },
]

export function roleChoicesFor(viewer: string | null) {
  const roles: readonly string[] = staffRolesGrantedBy({ role: viewer })
  return ROLE_CHOICES.filter(choice => choice.value === 'none' || roles.includes(choice.value))
}

const roleName = (value: string | null) => value ?? 'no role'

export async function changeStaffRole(
  user: RoleTarget,
  choice: string,
  io: { ask: (request: ConfirmRequest) => Promise<boolean>, send: (path: string, body: { role: string | null }) => Promise<unknown> },
): Promise<boolean> {
  const next = choice === 'none' ? null : choice
  if (next === user.role) return false
  const ok = await io.ask({
    title: `Change the role of ${user.username || user.name || user.email || user.id}?`,
    body: `${roleName(user.role)} → ${roleName(next)}. A lower role signs the account out everywhere.`,
    confirmLabel: 'Change role',
    danger: staffRank({ role: next }) < staffRank(user),
  })
  if (!ok) return false
  await io.send(`/api/admin/users/${user.id}/role`, { role: next })
  return true
}
