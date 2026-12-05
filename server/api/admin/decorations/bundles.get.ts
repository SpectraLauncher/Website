export default defineEventHandler(async (event) => {
  await requireDecorationAdmin(event)
  await requireAdmin(event)
  return { items: await listDecorationBundles(true) }
})
