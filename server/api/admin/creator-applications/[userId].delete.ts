export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const staff = await requireAdmin(event)

  const userId = getRouterParam(event, 'userId')
  const submittedAt = getQuery(event).created
  const created = typeof submittedAt === 'string' ? Number(submittedAt) : NaN
  if (!userId || !Number.isSafeInteger(created) || created <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'invalid creator application' })
  }

  // An old confirmation cannot remove an application submitted after the previous one was deleted.
  const deleted = await exec('DELETE FROM creator_application WHERE user_id = $1 AND created = $2', [userId, created])
  if (deleted) {
    await recordStaffAction({
      actor: staff,
      action: 'creator_application.delete',
      subjectKind: 'user',
      subjectId: userId,
    })
  }
  return { deleted: deleted > 0 }
})
