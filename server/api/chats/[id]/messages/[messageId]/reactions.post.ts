export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  rateLimit(event, { key: `chat-react:${me.id}`, limit: 60, windowMs: 30_000 })

  const { emoji, on } = await readBody<{ emoji?: unknown, on?: unknown }>(event) ?? {}
  const one = cleanChatEmoji(emoji)
  if (!one) throw createError({ statusCode: 400, statusMessage: 'that is not one emoji' })

  const id = chatMessageId(getRouterParam(event, 'messageId'))
  if (!id) throw createError({ statusCode: 404, statusMessage: 'no such message' })
  return { message: await reactToChat(me.id, getRouterParam(event, 'id')!, id, one, on !== false) }
})
