export default defineEventHandler(async (event) => {
  const user = await requireCatalogAuthor(event)
  rateLimit(event, { key: `server-ping:${user.id}`, limit: 10, windowMs: 60_000 })

  const { address } = await readBody<{ address?: unknown }>(event) ?? {}
  if (!parseServerAddress(address)) throw createError({ statusCode: 400, statusMessage: 'that is not a server address' })

  const answer = await pingServer(String(address)).catch(() => null)
  return { online: Boolean(answer), ...(answer ?? {}) }
})
