export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  rateLimit(event, { key: `chat-edit:${me.id}`, limit: 30, windowMs: 60_000 })

  const name = cleanChatName((await readBody<{ name?: unknown }>(event))?.name)
  if (!name) throw createError({ statusCode: 400, statusMessage: 'give the group a name' })
  return { chat: await renameGroup(me.id, getRouterParam(event, 'id')!, name) }
})
