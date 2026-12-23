export default defineEventHandler(async (event) => {
  await requireModeration(event)

  const project = await projectByIdOrSlug(String(getRouterParam(event, 'id') ?? ''))
  if (!project) throw createError({ statusCode: 404, statusMessage: 'no such project' })

  const versions = await versionsOf(project.id, true)
  const files = await filesForVersions(versions.map(v => v.id))
  const gallery = await galleryOf(project.id)
  const owner = await projectOwner(project.owner_id, project.org_id)
  const [scans, reviewers] = await Promise.all([projectScans(project.id), reviewersOf([project.id])])

  return {
    project: { ...fullProject(project, versions, files), owner, requestedStatus: project.requested_status ?? null },
    gallery,
    server: (await serversOf([project])).get(project.id) ?? null,
    scans,
    reviewer: reviewers[project.id] ?? null,
  }
})
