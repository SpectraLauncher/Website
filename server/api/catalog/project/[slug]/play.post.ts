// The launcher tells us somebody joined. Once a day per visitor, so the count
// says how many people play there and not how often one of them reconnects.
export default defineEventHandler(async (event) => {
  const viewer = await requireCatalogRead(event)
  rateLimit(event, { key: `play:${clientIp(event)}`, limit: 20, windowMs: 60_000 })

  const project = await projectByIdOrSlug(String(getRouterParam(event, 'slug') ?? ''))
  if (project?.type !== 'server' || !await visibleProject(project, viewer)) {
    throw createError({ statusCode: 404, statusMessage: 'no such server' })
  }
  if (isLinkable(project.status)) await recordPlay(event, project.id)
  return { ok: true }
})
