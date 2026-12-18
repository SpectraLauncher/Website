export default defineEventHandler(async (event) => {
  const { project, user } = await editableProject(event, 'upload_version')
  rateLimit(event, { key: `modrinth-push:${user.id}`, limit: 10, windowMs: 3_600_000 })
  return await pushVersion(project, String(getRouterParam(event, 'version') ?? ''), await modrinthToken(event, user.id))
})
