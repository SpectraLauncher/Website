/** Brings the chosen Modrinth collections over, pointing at Modrinth for whatever is not here. */
export default defineEventHandler(async (event) => {
  const user = await requireCatalogAuthor(event)
  rateLimit(event, { key: `modrinth-import-collections:${user.id}`, limit: 10, windowMs: 3_600_000 })

  const body = await readBody<{ ids?: unknown }>(event)
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9]{1,16}$/.test(id)))] : []
  if (!ids.length || ids.length > 20) throw createError({ statusCode: 400, statusMessage: 'choose between 1 and 20 collections' })

  const token = await modrinthToken(event, user.id)
  const results: CollectionImport[] = []
  for (const id of ids) {
    try { results.push(await importCollection(user, token, id)) }
    catch (error) { results.push({ id, status: 'refused', reason: (error as { statusMessage?: string }).statusMessage ?? 'could not be imported' }) }
  }
  return { results }
})
