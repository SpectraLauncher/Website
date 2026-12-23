import { isDecorationType } from '../../../../shared/utils/catalog-types'
import { organizationAnalyticsRange } from '../../../../shared/utils/org-analytics-range'

export default defineEventHandler(async (event) => {
  await requireCatalogRead(event)
  const user = await requireUser(event)

  const query = getQuery(event)
  const days = Math.min(Math.max(Number(query.days) || 30, 1), 365)
  const orgs = await organizationsOf(user.id)

  // Narrowed to one organization for its own analytics tab. Filtering the list
  // the caller already belongs to is what keeps this from becoming a way to
  // read somebody else's numbers.
  const wanted = typeof query.org === 'string' ? query.org : ''
  const scope = wanted ? orgs.filter(org => org.slug === wanted) : orgs

  if (wanted && !scope.length) {
    throw createError({ statusCode: 404, statusMessage: 'no such organization' })
  }

  const all = wanted
    ? await orgProjects(scope[0]!.id, true)
    : await ownedProjects(user.id, orgs.map(org => org.id))

  // One project's own tab. Narrowing what the caller already owns is what keeps
  // this from reading somebody else's numbers.
  const only = typeof query.project === 'string' ? query.project : ''
  const mine = only ? all.filter(p => p.id === only || p.slug === only)
    // Decorations have a catalog of their own, so they stay out of a person's overview.
    : wanted ? all : all.filter(p => !isDecorationType(p.type))

  if (only && !mine.length) {
    throw createError({ statusCode: 404, statusMessage: 'no such project' })
  }

  if (query.period !== undefined) {
    const first = mine.reduce((earliest, p) => Math.min(earliest, Number(p.published ?? p.created)), Date.now())
    const range = organizationAnalyticsRange(query.period, query.from, query.to, first)
    if (!range) throw createError({ statusCode: 400, statusMessage: 'invalid analytics date range' })

    const samples = await q<{ project_id: string, day: string, views: number, downloads: number }>(
      `SELECT project_id, to_char(date_trunc($4, day::date::timestamp), 'YYYY-MM-DD') AS day,
              sum(views)::float8 AS views, sum(downloads)::float8 AS downloads
       FROM project_metric WHERE project_id = ANY($1) AND day BETWEEN $2 AND $3
       GROUP BY project_id, 2 ORDER BY day`,
      [mine.map(p => p.id), range.start, range.end, range.bucket],
    )
    const series = Map.groupBy(samples, sample => sample.project_id)
    const projects = mine.map((p) => {
      const points = series.get(p.id) ?? []
      return {
        id: p.id, title: p.title, path: projectPath(p.type, p.slug), icon: p.icon,
        views: points.reduce((sum, point) => sum + point.views, 0),
        downloads: points.reduce((sum, point) => sum + point.downloads, 0),
        series: points.map(({ day, views, downloads }) => ({ day, views, downloads })),
      }
    }).sort((a, b) => b.views - a.views)

    return { ...range, projects, totals: {
      views: projects.reduce((sum, p) => sum + p.views, 0),
      downloads: projects.reduce((sum, p) => sum + p.downloads, 0),
    } }
  }

  const projects = await Promise.all(mine.map(async (project) => {
    const totals = await totalsForProject(project.id)
    return {
      id: project.id,
      title: project.title,
      path: projectPath(project.type, project.slug),
      views: totals?.views ?? 0,
      downloads: totals?.downloads ?? 0,
      series: await metricsForProject(project.id, days),
    }
  }))

  return {
    days,
    projects: projects.sort((a, b) => b.views - a.views),
    totals: {
      views: projects.reduce((sum, p) => sum + p.views, 0),
      downloads: projects.reduce((sum, p) => sum + p.downloads, 0),
    },
  }
})
