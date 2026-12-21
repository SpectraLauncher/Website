export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  await requireAdmin(event)
  return readCreatorConversation(event, getRouterParam(event, 'userId')!, true)
})
