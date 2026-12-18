/** Who bought or was given one decoration, and who can still wear it. */
export default defineEventHandler(async (event) => {
  await requireDecorationAdmin(event)
  await requireAdmin(event)
  const id = String(getRouterParam(event, 'id') ?? '')
  if (!(await listDecorations(undefined, true, true)).some(item => item.id === id)) throw createError({ statusCode: 404, statusMessage: 'Decoration not found' })
  return { owners: await decorationOwners(id, await listDecorationBundles(true)) }
})
