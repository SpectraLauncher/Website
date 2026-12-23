export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const report = await one('SELECT * FROM crash_reports WHERE id = $1', [getRouterParam(event, 'id')])
  if (!report) throw createError({ statusCode: 404, statusMessage: 'no such report' })
  return report
})
