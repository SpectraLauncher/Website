// The code to put on the original before claiming a project. Anyone signed in
// may ask: it proves nothing until it turns up somewhere only the author writes.
export default defineEventHandler(async (event) => {
  const viewer = await requireCatalogRead(event)
  const user = await requireUser(event)

  const project = await projectByIdOrSlug(String(getRouterParam(event, 'slug') ?? ''))
  if (!project || !await visibleProject(project, viewer)) {
    throw createError({ statusCode: 404, statusMessage: 'no such project' })
  }

  return { code: claimCode(user.id, project.id) }
})
