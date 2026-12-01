export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const body = await readBody<{ username?: string, approved?: boolean }>(event)
  if (typeof body?.username !== 'string' || typeof body.approved !== 'boolean') throw createError({ statusCode: 400, statusMessage: 'Enter a username and approval decision' })
  const user = await one<{ id: string }>('SELECT id FROM "user" WHERE LOWER(username) = LOWER($1) AND banned IS NOT TRUE', [body.username.trim()])
  if (!user) throw createError({ statusCode: 404, statusMessage: 'User not found' })
  if (body.approved) await exec('INSERT INTO cosmetic_creator (user_id, approved_by, created) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO NOTHING', [user.id, admin.id, Date.now()])
  else await exec('DELETE FROM cosmetic_creator WHERE user_id = $1', [user.id])
  await recordStaffAction({ actor: admin, action: body.approved ? 'cosmetic.creator.approve' : 'cosmetic.creator.revoke', subjectKind: 'user', subjectId: user.id, summary: `${body.approved ? 'Approved' : 'Revoked'} decoration publishing for ${body.username.trim()}` })
  return { ok: true }
})
