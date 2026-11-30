export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  rateLimit(event, { key: `chat-send:${me.id}`, limit: 30, windowMs: 30_000 })

  const { body, nonce } = await readBody<{ body?: unknown, nonce?: unknown }>(event) ?? {}
  const text = cleanChatText(body)
  if (!text) throw createError({ statusCode: 400, statusMessage: 'the message is empty or too long' })

  const mark = typeof nonce === 'string' && /^[\w-]{1,40}$/.test(nonce) ? nonce : undefined
  return { message: await sendChatMessage(me.id, getRouterParam(event, 'id')!, text, mark) }
})
