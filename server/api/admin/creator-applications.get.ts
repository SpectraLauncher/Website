export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  await requireAdmin(event)

  const pageSize = 25
  const offset = Number(getQuery(event).offset || 0)
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw createError({ statusCode: 400, statusMessage: 'invalid applications offset' })
  }

  const rows = await q<{ userId: string, name: string, email: string, projectUrl: string, note: string, created: string }>(
    `SELECT a.user_id AS "userId", u.name, u.email, a.project_url AS "projectUrl", a.note, a.created
     FROM creator_application a JOIN "user" u ON u.id = a.user_id
     ORDER BY a.created DESC, a.user_id LIMIT $1 OFFSET $2`,
    [pageSize + 1, offset],
  )
  return {
    applications: rows.slice(0, pageSize).map(row => ({ ...row, created: Number(row.created) })),
    nextOffset: rows.length > pageSize ? offset + pageSize : null,
  }
})
