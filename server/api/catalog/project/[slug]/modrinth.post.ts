export default defineEventHandler(async (event) => {
  const { project, user } = await editableProject(event, 'edit_details')
  rateLimit(event, { key: `modrinth-link:${user.id}`, limit: 10, windowMs: 3_600_000 })
  const body = await readBody<{ id?: unknown }>(event)
  const id = typeof body?.id === 'string' && /^[A-Za-z0-9]{1,16}$/.test(body.id) ? body.id : ''
  if (!id) throw createError({ statusCode: 400, statusMessage: 'which Modrinth project?' })
  return await linkExisting(project, user.id, await modrinthToken(event, user.id), id)
})
