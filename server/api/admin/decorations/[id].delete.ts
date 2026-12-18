/** Removes a draft nobody holds, its files with it. Anything a player has, or ever paid for, stays. */
export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const id = String(getRouterParam(event, 'id') ?? '')
  const project = await one<{ id: string, title: string, status: string, builtin: string | null }>(
    `SELECT id, title, status, meta->>'builtinId' AS builtin FROM project WHERE id = $1 AND type = 'cosmetic'`, [id])
  if (!project) throw createError({ statusCode: 404, statusMessage: 'Decoration not found' })
  if (project.builtin) throw createError({ statusCode: 409, statusMessage: 'A built-in decoration comes back on the next start, so it cannot be deleted' })
  if (project.status === 'published') throw createError({ statusCode: 409, statusMessage: 'Unpublish the decoration first' })
  if (await one(`SELECT 1 FROM cosmetic_purchase WHERE items @> ARRAY[$1]::text[]
    UNION ALL SELECT 1 FROM cosmetic_grant WHERE item_id = $1 LIMIT 1`, [id])) {
    throw createError({ statusCode: 409, statusMessage: 'Somebody bought, is buying or was given this decoration' })
  }
  if (await one('SELECT 1 FROM cosmetic_bundle WHERE items @> ARRAY[$1]::text[]', [id])) throw createError({ statusCode: 409, statusMessage: 'Take the decoration out of its bundles first' })

  await exec('UPDATE cosmetic_wardrobe SET wear = array_remove(wear, $1), revision = revision + 1, updated = $2 WHERE $1 = ANY(wear)', [id, Date.now()])
  await deleteProject(id)
  await recordStaffAction({ actor: admin, action: 'cosmetic.delete', subjectKind: 'project', subjectId: id, summary: `Deleted the decoration ${project.title}` })
  return { ok: true }
})
