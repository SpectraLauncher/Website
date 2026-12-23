export default defineEventHandler(async (event) => {
  const admin = await requireCatalogWrite(event)

  const project = await projectByIdOrSlug(String(getRouterParam(event, 'id') ?? ''))
  if (!project) throw createError({ statusCode: 404, statusMessage: 'no such project' })
  if (project.type === 'addon') {
    throw createError({ statusCode: 400, statusMessage: 'upload addon versions from the project page' })
  }

  if (!hasVersions(project.type)) throw createError({ statusCode: 400, statusMessage: 'a server has no versions' })

  await requireHeadroom(project.id, 'versionsPerProject', project.owner_id ?? admin.id)
  await requireHeadroom(project.id, 'versionsPerDay', project.owner_id ?? admin.id)

  const body = await readBody<VersionInput>(event) ?? {}
  const waitForFiles = project.approved !== null && isLinkable(project.status) && !isDecorationType(project.type)
  const version = await createVersion(project.id, body, waitForFiles ? 'scan' : null)

  setResponseStatus(event, 201)
  return { version: shortVersion(version, []) }
})
