export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireUser(event)
  rateLimit(event, { key: `creator-application:${user.id}`, limit: 5, windowMs: 3_600_000 })

  if (getHeader(event, 'content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    throw createError({ statusCode: 415, statusMessage: 'expected a JSON application' })
  }
  const body = await readBody<{ projectUrl?: unknown, note?: unknown }>(event)
  const project = typeof body?.projectUrl === 'string' && body.projectUrl.length <= 500
    ? URL.parse(body.projectUrl.trim()) : null
  if (!project || project.protocol !== 'https:' || !project.hostname.includes('.') || project.username || project.password || project.href.length > 500) {
    throw createError({ statusCode: 400, statusMessage: 'invalid project URL', data: { field: 'projectUrl' } })
  }
  const note = typeof body?.note === 'string' ? body.note.trim() : ''
  if (note.length > 1000 || (body?.note !== undefined && typeof body.note !== 'string')) {
    throw createError({ statusCode: 400, statusMessage: 'invalid application note', data: { field: 'note' } })
  }

  await exec(`INSERT INTO creator_application (user_id, project_url, note, created)
    VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO NOTHING`, [user.id, project.href, note, Date.now()])
  return { submitted: true }
})
