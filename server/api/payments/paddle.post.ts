/**
 * Paddle notifications. Only a 2xx tells Paddle the event arrived, so anything
 * that fails answers non-2xx and is retried. An unsigned request gets the same
 * 404 as any missing route.
 */
export default defineEventHandler(async (event) => {
  const raw = await readRawBody(event, 'utf8') ?? ''
  const signature = getHeader(event, 'paddle-signature') ?? ''
  if (!verifyPaddleSignature(raw, signature, useRuntimeConfig().paddleWebhookSecret)) throw createError({ statusCode: 404, statusMessage: 'not found' })
  await applyPaddleEvent(JSON.parse(raw))
  return { received: true }
})
