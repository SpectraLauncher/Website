export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  await requireAdmin(event)
  const raw = getQuery(event).before
  const before = raw === undefined ? null : typeof raw === 'string' ? Number(raw) : NaN
  if (before !== null && (!Number.isSafeInteger(before) || before <= 0)) {
    throw createError({ statusCode: 400, statusMessage: 'invalid conversations cursor' })
  }

  const rows = await q<{ id: string, user_id: string, name: string, created: string, from_staff: boolean }>(
    `SELECT m.id, m.user_id, u.name, m.created, m.from_staff
     FROM (SELECT max(id) AS id FROM creator_message GROUP BY user_id) latest
     JOIN creator_message m ON m.id = latest.id JOIN "user" u ON u.id = m.user_id
     WHERE ($1::bigint IS NULL OR m.id < $1) ORDER BY m.id DESC LIMIT 26`, [before],
  )
  return {
    conversations: rows.slice(0, 25).map(row => ({
      userId: row.user_id, name: row.name, created: Number(row.created), fromStaff: row.from_staff,
    })),
    before: rows.length > 25 ? Number(rows[24]!.id) : null,
  }
})
