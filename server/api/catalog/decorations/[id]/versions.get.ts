export default defineEventHandler(async (event) => {
  const user = await requireDecorationCreator(event)
  setHeader(event, 'Cache-Control', 'private, no-store')
  return decorationVersionFiles(user, String(getRouterParam(event, 'id') ?? ''))
})
