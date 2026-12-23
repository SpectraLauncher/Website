export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const signature = getQuery(event).signature
  if (typeof signature === 'string' && signature) {
    return {
      reports: await q(
        `SELECT id, created, title, version, os, arch, mc, loader, code FROM crash_reports
         WHERE signature = $1 ORDER BY created DESC LIMIT 50`,
        [signature],
      ),
    }
  }

  const days = (count: number) => Date.now() - count * 86_400_000

  return {
    totals: await one(
      `SELECT COUNT(*) FILTER (WHERE created >= $1)::int AS day, COUNT(*) FILTER (WHERE created >= $2)::int AS week,
              COUNT(*)::int AS all, COUNT(DISTINCT signature)::int AS crashes
       FROM crash_reports`,
      [days(1), days(7)],
    ),
    groups: await q(
      `SELECT signature, COUNT(*)::int AS count, MAX(created) AS last,
              (ARRAY_AGG(title ORDER BY created DESC))[1] AS title,
              ARRAY_AGG(DISTINCT mc) FILTER (WHERE mc IS NOT NULL) AS mc,
              ARRAY_AGG(DISTINCT loader) FILTER (WHERE loader IS NOT NULL) AS loaders,
              ARRAY_AGG(DISTINCT version) FILTER (WHERE version IS NOT NULL) AS versions,
              ARRAY_AGG(DISTINCT os) FILTER (WHERE os IS NOT NULL) AS systems
       FROM crash_reports GROUP BY signature ORDER BY count DESC, last DESC LIMIT 100`,
    ),
  }
})
