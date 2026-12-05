import { listDecorationBundles, listDecorations } from '../../../utils/decoration-catalog'
import { isAdmin } from '../../../../shared/utils/staff-roles'

export default defineEventHandler(async (event) => {
  const viewer = await requireDecorationsRead(event)
  // Administrators set prices from this list, so they see the stored ones even while sales are off.
  const admin = isAdmin(viewer as { role?: string } | null)
  const [items, bundles, owned] = await Promise.all([listDecorations(undefined, admin), listDecorationBundles(admin), viewer ? ownedDecorations(viewer.id) : []])
  return { items, bundles, owned }
})
