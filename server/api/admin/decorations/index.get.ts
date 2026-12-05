/** Every decoration, drafts included, with stored prices: the administration list. */
export default defineEventHandler(async (event) => {
  await requireDecorationAdmin(event)
  await requireAdmin(event)
  return { items: await listDecorations(undefined, true, true) }
})
