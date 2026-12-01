export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  const body = await readBody<{ wear?: unknown, revision?: unknown }>(event)
  if (!Array.isArray(body?.wear) || body.wear.length > 5 || body.wear.some(id => typeof id !== 'string') || !Number.isInteger(body.revision) || Number(body.revision) < 0) throw createError({ statusCode: 400, statusMessage: 'Invalid outfit' })
  const known = await listDecorations()
  const selected = body.wear.map(id => known.find(item => item.id === id))
  if (selected.some(item => !item) || new Set(selected.map(item => item!.slot)).size !== selected.length) throw createError({ statusCode: 400, statusMessage: 'Choose one published decoration per slot' })
  rateLimit(event, { key: `decoration-wardrobe:${user.id}`, limit: 30, windowMs: 60_000 })
  const row = await one<{ wear: string[], revision: number }>(`INSERT INTO cosmetic_wardrobe (user_id, wear, revision, updated)
    SELECT $1,$2,1,$4 WHERE $3 = 0 OR EXISTS (SELECT 1 FROM cosmetic_wardrobe WHERE user_id = $1)
    ON CONFLICT (user_id) DO UPDATE SET wear = EXCLUDED.wear, revision = cosmetic_wardrobe.revision + 1, updated = EXCLUDED.updated
    WHERE cosmetic_wardrobe.revision = $3 RETURNING wear, revision`, [user.id, body.wear, body.revision, Date.now()])
  if (!row) throw createError({ statusCode: 409, statusMessage: 'Your outfit changed in another window. Reload it before saving again.' })
  return row
})
