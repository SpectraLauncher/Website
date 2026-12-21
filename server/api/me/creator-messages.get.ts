export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireUser(event)
  return readCreatorConversation(event, user.id, false)
})
