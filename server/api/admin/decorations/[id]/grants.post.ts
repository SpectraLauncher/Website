/** Gives a decoration to an account by username, free and independent of any purchase. */
export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const id = String(getRouterParam(event, 'id') ?? '')
  const body = await readBody<{ username?: unknown }>(event)
  const username = typeof body?.username === 'string' ? body.username.trim() : ''
  if (!username) throw createError({ statusCode: 400, statusMessage: 'Enter a username' })
  const item = (await listDecorations(undefined, true, true)).find(entry => entry.id === id)
  if (!item) throw createError({ statusCode: 404, statusMessage: 'Decoration not found' })
  const user = await one<{ id: string, username: string }>('SELECT id, username FROM "user" WHERE LOWER(username) = LOWER($1)', [username])
  if (!user) throw createError({ statusCode: 404, statusMessage: 'User not found' })
  const granted = await grantDecoration(item.id, user.id, admin)
  if (granted) await recordStaffAction({ actor: admin, action: 'cosmetic.grant', subjectKind: 'user', subjectId: user.id, summary: `Gave ${item.title} to ${user.username}`, meta: { item: item.id } })
  return { granted, user: { id: user.id, username: user.username } }
})
