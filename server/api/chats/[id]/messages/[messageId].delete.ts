export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  rateLimit(event, { key: `chat-edit:${me.id}`, limit: 30, windowMs: 60_000 })

  const id = chatMessageId(getRouterParam(event, 'messageId'))
  if (!id) throw createError({ statusCode: 404, statusMessage: 'no such message' })
  await deleteChatMessage(me.id, getRouterParam(event, 'id')!, id)
  return { ok: true }
})
