export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  rateLimit(event, { key: `chat-send:${me.id}`, limit: 30, windowMs: 30_000 })

  const { body, share, replyTo, nonce } = await readBody<{
    body?: unknown
    share?: unknown
    replyTo?: unknown
    nonce?: unknown
  }>(event) ?? {}

  // Says whether a code exists, so it gets the tight budget codes have elsewhere.
  if (share) rateLimit(event, { key: `chat-share:${me.id}`, limit: 10, windowMs: 60_000 })

  return {
    message: await sendChatMessage(me.id, getRouterParam(event, 'id')!, {
      text: cleanChatText(body),
      share: typeof share === 'string' ? share : null,
      replyTo: chatMessageId(replyTo),
      nonce: typeof nonce === 'string' && /^[\w-]{1,40}$/.test(nonce) ? nonce : undefined,
    }),
  }
})
