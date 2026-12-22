
export default defineEventHandler(async (event) => {
  await requireCatalogRead(event)
  const collection = await requireOwnCollection(event)
  if (collection.kind === 'followed') throw createError({ statusCode: 409, statusMessage: 'this collection is managed by following projects' })

  await deleteCollection(collection.id)
  return { deleted: true }
})
