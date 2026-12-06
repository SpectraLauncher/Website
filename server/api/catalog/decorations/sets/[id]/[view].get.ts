export default defineEventHandler(async event => {
  const user = await requireDecorationsRead(event)
  rateLimit(event, { key: `decoration-render:${clientIp(event)}`, limit: 180, windowMs: 60_000 })
  const id = getRouterParam(event, 'id') || ''
  const view = getRouterParam(event, 'view') || ''
  const size = Number(getQuery(event).size || 512)
  if (!['primary.png', 'alternate.png'].includes(view) || ![256, 512, 768].includes(size)) throw createError({ statusCode: 404 })
  const rows = await q<{ sha512: string }>(`
    SELECT latest.sha512 FROM cosmetic_bundle s
    CROSS JOIN LATERAL unnest(s.items) WITH ORDINALITY AS item(project_id, position)
    JOIN project p ON p.id = item.project_id AND p.type = 'cosmetic' AND (p.status = 'published' OR $2)
    JOIN LATERAL (
      SELECT f.sha512 FROM version v JOIN version_file f ON f.version_id = v.id
      WHERE v.project_id = p.id AND f.is_primary ORDER BY v.created DESC LIMIT 1
    ) latest ON TRUE
    WHERE s.id = $1 ORDER BY item.position`, [id, isAdmin(user as { role?: string } | null)])
  if (!rows.length) throw createError({ statusCode: 404 })
  const hashes = rows.map(row => row.sha512)
  const contents = async () => {
    const blobs = new Map((await q<{ sha512: string, content: Buffer }>('SELECT sha512, content FROM cosmetic_blob WHERE sha512 = ANY($1)', [hashes])).map(blob => [blob.sha512, blob.content]))
    return hashes.map(hash => blobs.get(hash)).filter((blob): blob is Buffer => !!blob)
  }
  const result = await cachedOutfitRender(hashes, contents, size, view === 'alternate.png')
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'Content-Type', 'image/png')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return Buffer.from(result, 'base64')
})
