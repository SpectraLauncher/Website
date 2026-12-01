export default defineEventHandler(async (event) => {
  const user = await requireDecorationCreator(event)
  const body = await readBody<{ id?: string, publish?: boolean }>(event)
  if (typeof body?.id !== 'string' || typeof body.publish !== 'boolean') throw createError({ statusCode: 400 })
  const row = await one(`UPDATE project p SET status = $3, updated = $4, published = CASE WHEN $3 = 'published' THEN COALESCE(p.published, $4) ELSE p.published END
    WHERE p.id = $1 AND p.type = 'cosmetic' AND (p.owner_id = $2 OR $5)
    AND ($5 OR EXISTS (SELECT 1 FROM cosmetic_creator WHERE user_id = $2)) AND EXISTS (
      SELECT 1 FROM version v JOIN version_file f ON f.version_id = v.id JOIN cosmetic_blob b ON b.sha512 = f.sha512 WHERE v.project_id = p.id)
    RETURNING id, slug, status`, [body.id, user.id, body.publish ? 'published' : 'draft', Date.now(), isAdmin(user as { role?: string })])
  if (!row) throw createError({ statusCode: 404 })
  return row
})
