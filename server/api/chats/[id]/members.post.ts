export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  rateLimit(event, { key: `chat-edit:${me.id}`, limit: 30, windowMs: 60_000 })

  const { userIds } = await readBody<{ userIds?: unknown }>(event) ?? {}
  return { chat: await addToGroup(me.id, getRouterParam(event, 'id')!, cleanChatIds(userIds, me.id)) }
})
