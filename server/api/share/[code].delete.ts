
export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  const code = normalizeCode(getRouterParam(event, 'code'))

  const row = await one<{ object_key: string | null, pending_key: string | null }>(
    `WITH previous AS (SELECT code, object_key, pending_key FROM shares WHERE code = $1 AND owner_id = $2 FOR UPDATE)
     UPDATE shares SET expires = $3, object_key = NULL, pending_key = NULL, pending_at = NULL,
       pending_by = NULL, pending_size = NULL
     FROM previous WHERE shares.code = previous.code
     RETURNING previous.object_key, previous.pending_key`,
    [code, me.id, Date.now()],
  )
  if (!row) {
    throw createError({ statusCode: 404, statusMessage: 'no such share' })
  }

  if (row.object_key) await deleteArchive(row.object_key)
  if (row.pending_key) await deleteArchive(row.pending_key)
  await exec('DELETE FROM share_recipient WHERE code = $1', [code])

  return { ok: true }
})
