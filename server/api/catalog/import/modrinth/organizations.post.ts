/** Brings the chosen Modrinth organizations over; import them before their projects, which then land in them. */
export default defineEventHandler(async (event) => {
  const user = await requireCatalogAuthor(event)
  rateLimit(event, { key: `modrinth-import-orgs:${user.id}`, limit: 5, windowMs: 3_600_000 })

  const body = await readBody<{ ids?: unknown }>(event)
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9]{1,16}$/.test(id)))] : []
  if (!ids.length || ids.length > 10) throw createError({ statusCode: 400, statusMessage: 'choose between 1 and 10 organizations' })

  const token = await modrinthToken(event, user.id)
  const results: OrgImport[] = []
  for (const id of ids) {
    try { results.push(await importOrganization(event, user, token, id)) }
    catch (error) { results.push({ id, status: 'refused', reason: (error as { statusMessage?: string, message?: string }).statusMessage ?? (error as Error).message ?? 'could not be imported' }) }
  }
  return { results }
})
