/** What the signed-in author has on Modrinth, and which of it is already here. */
export default defineEventHandler(async (event) => {
  const user = await requireCatalogAuthor(event)
  rateLimit(event, { key: `modrinth-list:${user.id}`, limit: 10, windowMs: 60_000 })
  return await importableFor(await modrinthToken(event, user.id))
})
