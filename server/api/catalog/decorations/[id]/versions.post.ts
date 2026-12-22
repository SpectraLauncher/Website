export default defineEventHandler(async (event) => {
  const user = await requireDecorationCreator(event)
  rateLimit(event, { key: `decoration-version:${user.id}`, limit: isAdmin(user) ? 300 : 30, windowMs: 3_600_000 })
  const id = String(getRouterParam(event, 'id') ?? '')
  const body = await decorationBody(event, 9_000_000)
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (body.action === 'preview') {
    const parsed = await prepareDecorationVersion(user, id, body)
    return { sha512: parsed.sha512, bundle: parsed.bundle }
  }
  if (body.action !== 'publish') throw createError({ statusCode: 400, statusMessage: 'Choose preview or publish' })
  const result = await saveDecorationVersion(user, id, body)
  forgetGameCatalog()
  if (isLinkable(result.status)) {
    const project = await projectByIdOrSlug(id)
    if (project) await notifyFollowers(project, { actorId: user.id, version: result.number, versionId: result.versionId })
  }
  if (isAdmin(user)) await recordStaffAction({ actor: user, action: 'cosmetic.version', subjectKind: 'project', subjectId: id, summary: `Uploaded decoration version ${result.number}` })
  setResponseStatus(event, 201)
  return result
})
