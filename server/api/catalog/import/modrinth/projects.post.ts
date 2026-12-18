/** Brings the chosen Modrinth projects over; their versions follow in the background. */
export default defineEventHandler(async (event) => {
  const user = await requireCatalogAuthor(event)
  rateLimit(event, { key: `modrinth-import:${user.id}`, limit: 5, windowMs: 3_600_000 })

  const body = await readBody<{ ids?: unknown, allVersions?: unknown, authorship?: unknown }>(event)
  if (body?.authorship !== true) throw createError({ statusCode: 400, statusMessage: 'confirm that you made these projects' })
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9]{1,16}$/.test(id)))] : []
  if (!ids.length || ids.length > 50) throw createError({ statusCode: 400, statusMessage: 'choose between 1 and 50 projects' })

  const token = await modrinthToken(event, user.id)
  const results: ProjectImport[] = []
  for (const id of ids) {
    try {
      const { result, versions, projectId } = await importProject(user, token, id)
      if (versions && projectId) await queueVersions(projectId, user.id, versions, body?.allVersions === true)
      results.push(result)
    }
    catch (error) {
      results.push({ id, status: 'refused', reason: (error as { statusMessage?: string }).statusMessage ?? 'could not be imported' })
    }
  }
  return { results }
})
