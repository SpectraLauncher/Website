const PING_MS = 25_000
// A stream outlives the check it was opened with, so it ends on its own and the
// client has to show a valid session again.
const LIFETIME_MS = 10 * 60_000

export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  requireChatKey()
  rateLimit(event, { key: `chat-stream:${me.id}`, limit: 30, windowMs: 60_000 })

  // Proxies hold back small responses unless told not to.
  setResponseHeader(event, 'x-accel-buffering', 'no')
  const stream = createEventStream(event)
  const close = () => { void stream.close() }

  // One after another, so a message that takes longer to read cannot overtake
  // the one before it.
  let queue = Promise.resolve()
  const unsubscribe = subscribeChat(me.id, (change) => {
    queue = queue.then(async () => {
      const message = change.type === 'message' || change.type === 'changed' ? await chatMessageFor(me.id, change.chat, change.id!) : undefined
      // Written by somebody this person blocked.
      if (message === null) return
      await stream.push({ event: 'chat', data: JSON.stringify({ ...change, message }) })
    }).catch(e => console.error('[chat] stream', e))
  }, close)

  const ping = setInterval(() => { void stream.push({ event: 'ping', data: '1' }) }, PING_MS)
  const end = setTimeout(close, LIFETIME_MS)
  stream.onClosed(() => {
    clearInterval(ping)
    clearTimeout(end)
    unsubscribe()
  })

  void stream.push({ event: 'ready', data: '1' })
  return stream.send()
})
