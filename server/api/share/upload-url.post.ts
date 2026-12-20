
export default defineEventHandler(async (event) => {
  const cfg = useRuntimeConfig()

  const owner = await requireUser(event)
  rateLimit(event, { key: `share-upload:${owner.id}`, limit: 10, windowMs: 60_000 })

  const r2 = useQuarantineR2()
  if (!r2) throw createError({ statusCode: 501, statusMessage: 'pack storage is not configured' })

  const body = await readBody<{
    size?: number
    name?: string
    mc?: string
    loader?: string
    mods?: number
    instance?: string
    code?: string
    base?: number
  }>(event) ?? {}

  const size = Number(body.size)
  if (!Number.isSafeInteger(size) || size <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'missing pack size' })
  }
  if (size > MAX_PACK_BYTES) {
    throw createError({
      statusCode: 413,
      statusMessage: `pack too large (${Math.round(size / 1048576)} MB, max ${MAX_PACK_BYTES / 1073741824} GB)`,
    })
  }

  await pruneShares()

  const now = Date.now()
  const instanceId = clampStr(body.instance, 64) ?? null
  const meta = {
    name: clampStr(body.name, 80) ?? 'Minecraft instance',
    mc_version: clampStr(body.mc, 24) ?? null,
    loader: clampStr(body.loader, 24) ?? null,
    mods: Number(body.mods) || 0,
  }

  const base = Number.isInteger(body.base) ? Number(body.base) : null

  // A collaborator names the code, since their instance id means nothing to
  // the owner's row. The owner may name it too, or let the instance find it.
  let existing: {
    code: string
    owner_id: string | null
    revision: number
    uploaded: boolean
    pending_by: string | null
    pending_at: string | null
    can_push: boolean | null
  } | undefined
  if (body.code) {
    existing = await one(
      `SELECT s.code, s.owner_id, s.revision, s.uploaded, s.pending_by, s.pending_at, r.can_push
       FROM shares s LEFT JOIN share_recipient r ON r.code = s.code AND r.user_id = $2
       WHERE s.code = $1 AND s.expires > $3`,
      [normalizeCode(body.code), owner.id, now],
    )
    if (!existing || !shareRole(existing.owner_id, owner.id, existing.can_push)) {
      throw createError({ statusCode: 404, statusMessage: 'no such share' })
    }
  } else if (instanceId) {
    existing = await one(
      `SELECT code, owner_id, revision, uploaded, pending_by, pending_at, NULL AS can_push
       FROM shares WHERE owner_id = $1 AND instance_id = $2`,
      [owner.id, instanceId],
    )
  }

  let code: string
  let revision: number
  let pendingKey: string

  if (existing) {
    const role = shareRole(existing.owner_id, owner.id, existing.can_push)!
    const refusal = pushRefusal(existing, { role, userId: owner.id, base, now })
    if (refusal) throw createError(refusal)

    code = existing.code
    revision = existing.uploaded ? existing.revision + 1 : existing.revision
    pendingKey = packKey(code, revision, true)
    // The name stays the owner's: a collaborator's copy may be called anything.
    // The pending_by condition repeats the busy check inside the UPDATE, so two
    // tickets asked for at the same instant cannot both claim the upload. A
    // pending_by with no pending_at is a cleaned-up upload and holds nothing.
    const claimed = await one(
      `UPDATE shares SET name = CASE WHEN $8::boolean THEN $1 ELSE name END, mc_version = $2,
              loader = $3, mods = $4, pending_key = $5, pending_at = $6, pending_by = $9, pending_size = $11
       WHERE code = $7 AND (pending_by IS NULL OR pending_by = $9 OR pending_at IS NULL OR pending_at < $10)
         AND revision = $12 AND uploaded = $13
         AND (owner_id = $9 OR (expires > $6 AND EXISTS (
           SELECT 1 FROM share_recipient WHERE share_recipient.code = shares.code AND user_id = $9 AND can_push)))
       RETURNING code`,
      [meta.name, meta.mc_version, meta.loader, meta.mods, pendingKey, now, code,
        role === 'owner', owner.id, now - UPLOAD_URL_TTL * 1000, size, existing.revision, existing.uploaded],
    )
    if (!claimed) throw createError(PUSH_BUSY)
  } else {
    code = await newCode()
    revision = 1
    pendingKey = packKey(code, revision, true)
    await exec(
      `INSERT INTO shares (code, created, expires, name, mc_version, loader, mods, size,
                           owner_id, instance_id, revision, uploaded, pending_key, pending_at, pending_by, pending_size)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, $9, 1, FALSE, $10, $2, $8, $11)`,
      [code, now, expiryFor(now), meta.name, meta.mc_version, meta.loader, meta.mods,
        owner.id, instanceId, pendingKey, size],
    )
  }

  return {
    code,
    revision,
    url: `${cfg.public.siteUrl}/s/${code}`,
    uploadId: pendingKey,
    uploadUrl: await r2SignedPut(r2, pendingKey, UPLOAD_URL_TTL, size),
    maxBytes: MAX_PACK_BYTES,
  }
})
