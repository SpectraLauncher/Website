
export default defineEventHandler(async (event) => {
  setHeader(event, 'access-control-allow-origin', '*')

  const code = normalizeCode(getRouterParam(event, 'code'))
  if (code.length !== 6) {
    throw createError({ statusCode: 400, statusMessage: 'malformed code' })
  }

  const { meta, preview, revision, url: wantsUrl } = getQuery(event)
  const row = await one<any>(
    `SELECT code, created, expires, name, mc_version, loader, mods, size, downloads,
            owner_id, revision, object_key
     FROM shares WHERE code = $1 AND expires > $2 AND uploaded = TRUE`,
    [code, Date.now()],
  )

  if (!row) {
    throw createError({ statusCode: 404, statusMessage: 'this code does not exist or has expired' })
  }

  if (revision !== undefined && String(row.revision) !== revision) {
    throw createError({ statusCode: 409, statusMessage: 'the shared pack has a newer revision' })
  }
  if (meta !== undefined) {
    const { object_key, ...rest } = row
    return { ...rest, created: Number(rest.created), expires: Number(rest.expires), size: Number(rest.size) }
  }

  if (!row.object_key) {
    throw createError({ statusCode: 404, statusMessage: 'this pack is no longer stored' })
  }

  const r2 = archiveStorage(row.object_key)
  if (!r2) throw createError({ statusCode: 501, statusMessage: 'pack storage is not configured' })
  const url = await r2SignedGet(r2, row.object_key)
  if (preview !== undefined) return { url, revision: row.revision }

  await exec('UPDATE shares SET downloads = downloads + 1 WHERE code = $1', [code])

  if (row.owner_id) {
    const user = await optionalUser(event)
    if (user && user.id !== row.owner_id) {
      await exec(
        `INSERT INTO share_recipient (code, user_id, sent, imported_revision) VALUES ($1, $2, $3, $4)
         ON CONFLICT (code, user_id) DO UPDATE SET imported_revision = EXCLUDED.imported_revision
         WHERE share_recipient.imported_revision IS NULL
            OR share_recipient.imported_revision <= EXCLUDED.imported_revision`,
        [code, user.id, Date.now(), row.revision],
      )
    }
    // The owner gets updates too, once collaborators push.
    if (user) {
      await clearNotifications(user.id, ['instance_invite', 'instance_update', 'instance_collab'],
        { shareCode: code })
    }
  }

  if (wantsUrl !== undefined) return { url }

  return sendRedirect(event, url, 302)
})
