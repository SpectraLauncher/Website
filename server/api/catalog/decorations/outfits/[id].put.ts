import { readWardrobeSettings } from '../../../../../shared/utils/decoration-options'
import { DECORATION_SLOTS } from '../../../../../shared/utils/decorations'

const MAX_OUTFITS = 50
const isId = (value: unknown) => typeof value === 'string' && /^[\w-]{1,64}$/.test(value)

export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')
  const body = await readBody<{ name?: unknown, wear?: unknown, settings?: unknown }>(event)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const wear = body?.wear
  if (!isId(id) || !name || name.length > 40 || !Array.isArray(wear) || !wear.length || wear.length > DECORATION_SLOTS.length || !wear.every(isId) || new Set(wear).size !== wear.length) throw createError({ statusCode: 400, statusMessage: 'Invalid outfit' })
  rateLimit(event, { key: `decoration-outfits:${user.id}`, limit: 60, windowMs: 60_000 })
  // Nothing here can be worn yet: putting an outfit on saves the wardrobe, and that checks what
  // is published and bought. So an outfit may keep a decoration that is gone for now.
  const settings = readWardrobeSettings(await listDecorations(), wear, body.settings)
  const saved = await one(`INSERT INTO cosmetic_outfit (user_id, id, name, wear, settings, created)
    SELECT $1,$2,$3,$4,$5::jsonb,$6 WHERE (SELECT COUNT(*) FROM cosmetic_outfit WHERE user_id = $1 AND id <> $2) < $7
    ON CONFLICT (user_id, id) DO UPDATE SET name = EXCLUDED.name, wear = EXCLUDED.wear, settings = EXCLUDED.settings
    RETURNING id, name, wear, settings, created`, [user.id, id, name, wear, JSON.stringify(settings), Date.now(), MAX_OUTFITS])
  if (!saved) throw createError({ statusCode: 409, statusMessage: `An account can keep ${MAX_OUTFITS} outfits` })
  return saved
})
