/** Opens a Paddle checkout for a paid decoration or bundle; the purchase is granted by the webhook. */
export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  rateLimit(event, { key: `decoration-checkout:${user.id}`, limit: 10, windowMs: 60_000 })
  const body = await readBody<{ kind?: unknown, id?: unknown }>(event)
  return createCheckout(user as { id: string, email?: string | null }, body?.kind, body?.id)
})
