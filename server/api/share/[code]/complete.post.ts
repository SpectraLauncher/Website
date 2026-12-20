
export default defineEventHandler(async (event) => {
  const me = await requireUser(event)
  const code = normalizeCode(getRouterParam(event, 'code'))
  rateLimit(event, { key: `share-complete:${me.id}`, limit: 12, windowMs: 60_000 })
  const body = await readBody<{ uploadId?: string, sha256?: string }>(event) ?? {}
  if (body.sha256 !== undefined && (typeof body.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(body.sha256))) {
    throw createError({ statusCode: 400, statusMessage: 'invalid pack checksum' })
  }

  const row = await one<{
    code: string
    owner_id: string | null
    revision: number
    uploaded: boolean
    object_key: string | null
    pending_key: string | null
    pending_by: string | null
    pending_at: string | null
    pending_size: string | null
    name: string | null
    can_push: boolean | null
  }>(
    `SELECT s.code, s.owner_id, s.revision, s.uploaded, s.object_key, s.pending_key, s.pending_by, s.pending_at, s.pending_size,
            s.name, r.can_push
     FROM shares s LEFT JOIN share_recipient r ON r.code = s.code AND r.user_id = $2
     WHERE s.code = $1`,
    [code, me.id],
  )

  const role = row ? shareRole(row.owner_id, me.id, row.can_push) : null
  if (!row || !role) {
    throw createError({ statusCode: 404, statusMessage: 'no such share' })
  }
  if (!row.pending_key) {
    throw createError({ statusCode: 409, statusMessage: 'nothing was being uploaded' })
  }
  const revision = row.uploaded ? row.revision + 1 : row.revision
  if (row.pending_by !== me.id
      || (body.uploadId !== undefined && body.uploadId !== row.pending_key)
      || !row.pending_key.startsWith(`pending/packs/${code}/${revision}/`)
      || Number(row.pending_at) <= Date.now() - UPLOAD_URL_TTL * 1000) {
    throw createError({ statusCode: 409, statusMessage: 'this upload is out of date' })
  }

  const r2 = useQuarantineR2()
  if (!r2) throw createError({ statusCode: 501, statusMessage: 'pack storage is not configured' })

  const stored = await r2Head(r2, row.pending_key)
  if (!stored?.etag) {
    throw createError({ statusCode: 409, statusMessage: 'the pack never arrived in storage' })
  }
  if (stored.size < 1 || stored.size > MAX_PACK_BYTES || stored.size !== Number(row.pending_size)) {
    throw createError({ statusCode: 400, statusMessage: 'uploaded pack size does not match' })
  }

  const published = packKey(code, revision)
  if (!await r2CopyArchive(r2, row.pending_key, published, stored.etag)) {
    throw createError({ statusCode: 409, statusMessage: 'pack changed while finishing the upload' })
  }

  if (body.sha256 !== undefined) {
    let matches = false
    try {
      matches = await r2Sha256(r2, published, stored.size) === body.sha256
    } finally {
      if (!matches) await r2Delete(r2, published)
    }
    if (!matches) throw createError({ statusCode: 400, statusMessage: 'uploaded pack checksum does not match' })
  }

  const previous = row.object_key
  const now = Date.now()
  const expires = expiryFor(now)
  const updated = await exec(
    `UPDATE shares SET object_key = $1, pending_key = NULL, pending_at = NULL, pending_by = NULL, pending_size = NULL,
            uploaded = TRUE,
            size = $2, revision = $3, expires = $4
     WHERE code = $5 AND pending_key = $6 AND pending_by = $7 AND revision = $8 AND uploaded = $9
       AND (owner_id = $7 OR (expires > $10 AND EXISTS (
         SELECT 1 FROM share_recipient WHERE share_recipient.code = shares.code AND user_id = $7 AND can_push)))`,
    [published, stored.size, revision, expires, code, row.pending_key, me.id, row.revision, row.uploaded, now],
  )
  if (!updated) {
    await r2Delete(r2, published)
    throw createError({ statusCode: 409, statusMessage: 'this upload is out of date' })
  }

  await r2Delete(r2, row.pending_key)
  if (previous) await deleteArchive(previous)

  if (role === 'collaborator') {
    await exec('UPDATE share_recipient SET imported_revision = $1 WHERE code = $2 AND user_id = $3',
      [revision, code, me.id])
  }

  if (revision > 1) {
    const recipients = await q<{ user_id: string }>(
      'SELECT user_id FROM share_recipient WHERE code = $1', [code])
    for (const userId of updateAudience(row.owner_id, recipients.map(r => r.user_id), me.id)) {
      await notify({
        userId,
        kind: 'instance_update',
        actorId: me.id,
        shareCode: code,
        data: { name: row.name, revision },
      })
    }
  }

  return { code, revision, expires, pushed: revision > 1 }
})
