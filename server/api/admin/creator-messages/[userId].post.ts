export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const staff = await requireAdmin(event)
  rateLimit(event, { key: `creator-message:${staff.id}`, limit: 20, windowMs: 60_000 })
  return sendCreatorMessage(event, getRouterParam(event, 'userId')!, staff.id, true)
})
