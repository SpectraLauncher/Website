export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  rateLimit(event, { key: `chat-edit:${me.id}`, limit: 30, windowMs: 60_000 })

  await removeFromGroup(me.id, getRouterParam(event, 'id')!, getRouterParam(event, 'userId')!)
  return { ok: true }
})
