export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  rateLimit(event, { key: `chat-edit:${me.id}`, limit: 30, windowMs: 60_000 })

  const { userId, name, userIds } = await readBody<{ userId?: unknown, name?: unknown, userIds?: unknown }>(event) ?? {}
  if (typeof userId === 'string') return { chat: await openDm(me.id, userId) }

  const title = cleanChatName(name)
  if (!title) throw createError({ statusCode: 400, statusMessage: 'give the group a name' })

  // A new group reaches people who did not ask for it.
  rateLimit(event, { key: `chat-group:${me.id}`, limit: 10, windowMs: 3_600_000 })
  return { chat: await createGroup(me.id, title, cleanChatIds(userIds, me.id)) }
})
