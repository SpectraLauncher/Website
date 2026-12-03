export default defineEventHandler(async (event) => {
  const user = await requireDecorationCreator(event)
  rateLimit(event, { key: `decoration-publish:${user.id}`, limit: 10, windowMs: 3_600_000 })
  const body = await decorationBody(event, 9_000_000)
  const result = await publishDecoration(user.id, body || {}, isAdmin(user as { role?: string }))
  setResponseStatus(event, 201)
  return result
})
