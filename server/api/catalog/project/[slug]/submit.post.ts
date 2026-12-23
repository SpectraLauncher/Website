
export default defineEventHandler(async (event) => {
  await requireCatalogRead(event)
  const user = await requireUser(event)

  const project = await projectByIdOrSlug(String(getRouterParam(event, 'slug') ?? ''))
  if (!project || !await canSeeThread(project, user)) {
    throw createError({ statusCode: 404, statusMessage: 'no such project' })
  }

  rateLimit(event, { key: `submit:${user.id}`, limit: 5, windowMs: 60_000 })

  if (!(await platformPolicy()).submissions) {
    throw createError({ statusCode: 503, statusMessage: 'submissions are closed right now' })
  }

  if (!isSubmittable(project.status)) {
    throw createError({ statusCode: 409, statusMessage: 'this project cannot be submitted' })
  }

  if (!hasVersions(project.type)) {
    if (serverProblem(serverInfo(project))) {
      throw createError({ statusCode: 409, statusMessage: 'fill in the server details before submitting' })
    }
  }
  else requireLicense({ license: project.license, licenseUrl: project.license_url, links: project.links })

  // Nothing to review without a file: an empty submission wastes a moderator's
  // turn and the author cannot tell why it came back.
  if (hasVersions(project.type) && !(await versionsOf(project.id)).length) {
    throw createError({ statusCode: 409, statusMessage: 'add a version before submitting' })
  }

  const updated = await updateProject(project.id, { status: 'pending' })

  const { body } = await readBody<{ body?: unknown }>(event) ?? {}
  const note = String(body ?? '').trim().slice(0, MAX_BODY)
  if (note) {
    await postMessage({
      projectId: project.id,
      authorId: user.id,
      staff: false,
      body: note,
      status: 'pending',
    })
  }

  await notifyStaff({ kind: 'project_message', actorId: user.id, projectId: project.id })

  return { status: updated.status }
})
