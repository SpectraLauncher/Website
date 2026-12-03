export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const bundle = await one<{ id: string, title: string }>('DELETE FROM cosmetic_bundle WHERE id = $1 RETURNING id, title', [getRouterParam(event, 'id')])
  if (!bundle) throw createError({ statusCode: 404, statusMessage: 'Bundle not found' })
  await recordStaffAction({ actor: admin, action: 'cosmetic.bundle.delete', subjectKind: 'cosmetic_bundle', subjectId: bundle.id, summary: `Deleted the decoration bundle ${bundle.title}` })
  return { ok: true }
})
