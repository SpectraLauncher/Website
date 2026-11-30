export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  return { chats: await chatsFor(me.id) }
})
