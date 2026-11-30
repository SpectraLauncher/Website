export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  const upTo = chatMessageId((await readBody<{ upTo?: unknown }>(event))?.upTo)
  if (!upTo) throw createError({ statusCode: 400, statusMessage: 'say up to which message' })

  await readChat(me.id, getRouterParam(event, 'id')!, upTo)
  return { ok: true }
})
