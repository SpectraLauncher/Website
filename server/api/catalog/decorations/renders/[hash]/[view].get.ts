export default defineEventHandler(async event => {
  const user = await requireDecorationsRead(event)
  rateLimit(event, { key: `decoration-render:${clientIp(event)}`, limit: 180, windowMs: 60_000 })
  const hash = getRouterParam(event, 'hash') || ''
  const view = getRouterParam(event, 'view') || ''
  const requestedSize = Number(getQuery(event).size || 512)
  if (!/^[a-f0-9]{128}$/.test(hash) || !['primary.png', 'alternate.png'].includes(view) || ![256, 512, 768].includes(requestedSize)) throw createError({ statusCode: 404 })
  const row = await one<{ content: Buffer }>(`SELECT b.content FROM cosmetic_blob b WHERE b.sha512 = $1 AND EXISTS (
    SELECT 1 FROM version_file f JOIN version v ON v.id = f.version_id JOIN project p ON p.id = v.project_id
    WHERE f.sha512 = b.sha512 AND p.type = 'cosmetic' AND (p.status = 'published' OR p.owner_id = $2 OR $3))`, [hash, user?.id || '', isAdmin(user as { role?: string } | null)])
  if (!row) throw createError({ statusCode: 404 })
  const result = await cachedDecorationRender(hash, row.content, requestedSize, view === 'alternate.png')
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'Content-Type', 'image/png')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return Buffer.from(result, 'base64')
})
