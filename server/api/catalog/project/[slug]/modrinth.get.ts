/** A Modrinth project of the author's own with the same name, to offer linking. Quiet when there is nothing to offer. */
export default defineEventHandler(async (event) => {
  const { project, user } = await editableProject(event, 'edit_details')
  rateLimit(event, { key: `modrinth-match:${user.id}`, limit: 30, windowMs: 60_000 })
  const token = await modrinthToken(event, user.id).catch(() => null)
  return { match: token ? await findMatch(project, token).catch(() => null) : null }
})
