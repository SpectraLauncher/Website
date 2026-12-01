export default defineEventHandler(async (event) => {
  const user = await requireDecorationCreator(event)
  return { canPublish: true, items: await listDecorations(user.id) }
})
