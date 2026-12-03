import { readWardrobeSettings, validateWardrobeSettings } from '../../../../shared/utils/decoration-options'
import { DECORATION_SLOTS, wearableIds } from '../../../../shared/utils/decorations'
import { validateCapeUploads } from '../../../utils/decoration-capes'

export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  const body = await readBody<{ wear?: unknown, revision?: unknown, settings?: unknown }>(event)
  if (!Array.isArray(body?.wear) || body.wear.length > DECORATION_SLOTS.length || body.wear.some(id => typeof id !== 'string') || !Number.isInteger(body.revision) || Number(body.revision) < 0) throw createError({ statusCode: 400, statusMessage: 'Invalid outfit' })
  const known = await listDecorations()
  const selected = body.wear.map(id => known.find(item => item.id === id))
  if (selected.some(item => !item) || new Set(selected.map(item => item!.slot)).size !== selected.length) throw createError({ statusCode: 400, statusMessage: 'Choose one published decoration per slot' })
  const owned = selected.some(item => item!.priceMinor) ? await ownedDecorations(user.id) : []
  if (wearableIds(body.wear, known, owned).length !== body.wear.length) throw createError({ statusCode: 403, statusMessage: 'Buy this decoration before wearing it' })
  let settings: Record<string, unknown> | null = null
  // Saves from before decoration options keep the options already stored. Options of
  // decorations taken off stay with the account, so putting one back on restores its look.
  if (body.settings !== undefined) {
    try { settings = validateWardrobeSettings(known, body.wear, body.settings) }
    catch (error) { throw createError({ statusCode: 400, statusMessage: (error as Error).message }) }
  }
  rateLimit(event, { key: `decoration-wardrobe:${user.id}`, limit: 30, windowMs: 60_000 })
  await validateCapeUploads(user.id, settings)
  const row = await one<{ wear: string[], revision: number, settings: unknown }>(`INSERT INTO cosmetic_wardrobe (user_id, wear, revision, updated, settings)
    SELECT $1,$2,1,$4,COALESCE($5::jsonb, '{}'::jsonb) WHERE $3 = 0 OR EXISTS (SELECT 1 FROM cosmetic_wardrobe WHERE user_id = $1)
    ON CONFLICT (user_id) DO UPDATE SET wear = EXCLUDED.wear, revision = cosmetic_wardrobe.revision + 1, updated = EXCLUDED.updated,
      settings = CASE WHEN $5::jsonb IS NULL THEN cosmetic_wardrobe.settings ELSE (cosmetic_wardrobe.settings - $2::text[]) || $5::jsonb END
    WHERE cosmetic_wardrobe.revision = $3 RETURNING wear, revision, settings`, [user.id, body.wear, body.revision, Date.now(), settings && JSON.stringify(settings)])
  if (!row) throw createError({ statusCode: 409, statusMessage: 'Your outfit changed in another window. Reload it before saving again.' })
  return { wear: row.wear, revision: row.revision, settings: readWardrobeSettings(known, known.map(item => item.id), row.settings) }
})
