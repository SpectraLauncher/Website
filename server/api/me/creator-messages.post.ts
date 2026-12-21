export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireUser(event)
  rateLimit(event, { key: `creator-message:${user.id}`, limit: 20, windowMs: 60_000 })
  return sendCreatorMessage(event, user.id, user.id, false)
})
