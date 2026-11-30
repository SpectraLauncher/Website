export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  return await chatMessages(me.id, getRouterParam(event, 'id')!, chatMessageId(getQuery(event).before) ?? 0)
})
