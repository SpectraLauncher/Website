
export default defineEventHandler(async (event) => {
  const staff = await requireModeration(event)

  const query = getQuery(event)
  const status = isReportStatus(query.status) ? query.status : 'open'
  // Decoration reports live in the decorations section, which is the admins'.
  const scope = query.scope === 'decorations' ? 'decorations' : 'catalog'
  if (scope === 'decorations' && !isAdmin(staff)) throw createError({ statusCode: 404, statusMessage: 'not found' })

  const list = await listReports({
    status,
    scope,
    limit: Number(query.limit) || 50,
    offset: Number(query.offset) || 0,
  })

  const targets = await Promise.all(list.rows.map(reportTarget))
  const reporters = await Promise.all(list.rows.map(row => (row.reporter_id
    ? one<{ username: string | null, name: string | null }>(
      'SELECT username, name FROM "user" WHERE id = $1', [row.reporter_id])
    : Promise.resolve(undefined))))

  return {
    reports: list.rows.map((row, i) => ({
      ...publicReport(row, targets[i] ?? null),
      reporter: reporters[i]
        ? { username: reporters[i]!.username, name: reporters[i]!.name }
        : null,
      // A day for anything claiming the file is dangerous, three for the rest.
      sla: slaState(row.reason, Number(row.created)),
    })),
    total: list.total,
    open: await openReportCount(scope),
  }
})
