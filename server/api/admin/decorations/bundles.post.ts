import { SLUG_MAX } from '../../../../shared/utils/catalog-slug'
import { DECORATION_PRICE_MAX } from '../../../../shared/utils/decorations'

/** Makes a bundle, or changes one when an id is given. */
export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const body = await readBody<{ id?: unknown, slug?: unknown, title?: unknown, summary?: unknown, items?: unknown, priceMinor?: unknown }>(event)
  const id = typeof body?.id === 'string' && body.id ? body.id : null
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const slug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : ''
  const summary = typeof body?.summary === 'string' ? body.summary.trim() : ''
  const items = Array.isArray(body?.items) ? [...new Set(body.items.filter((item): item is string => typeof item === 'string'))] : null
  const price = body?.priceMinor ?? 0
  if (!Number.isInteger(price) || Number(price) < 0 || Number(price) > DECORATION_PRICE_MAX) throw createError({ statusCode: 400, statusMessage: `Enter a price from 0 to ${DECORATION_PRICE_MAX / 100} USD` })
  if (!title || title.length > 80 || summary.length > 400 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > SLUG_MAX || !items || items.length > 60) {
    throw createError({ statusCode: 400, statusMessage: 'Enter a title, a lowercase slug and up to 60 decorations' })
  }
  const known = await q<{ id: string }>(`SELECT id FROM project WHERE type = 'cosmetic' AND id = ANY($1)`, [items])
  if (known.length !== items.length) throw createError({ statusCode: 400, statusMessage: 'One of the decorations no longer exists' })
  const now = Date.now()
  try {
    const saved = id
      ? await one<{ id: string }>('UPDATE cosmetic_bundle SET slug = $2, title = $3, summary = $4, items = $5, updated = $6, price_minor = $7 WHERE id = $1 RETURNING id', [id, slug, title, summary, items, now, price])
      : await one<{ id: string }>(`INSERT INTO cosmetic_bundle (id, slug, title, summary, items, position, created, updated, price_minor)
          VALUES ($1, $2, $3, $4, $5, (SELECT COALESCE(MAX(position) + 1, 0) FROM cosmetic_bundle), $6, $6, $7) RETURNING id`, [newId(), slug, title, summary, items, now, price])
    if (!saved) throw createError({ statusCode: 404, statusMessage: 'Bundle not found' })
    await recordStaffAction({ actor: admin, action: id ? 'cosmetic.bundle.update' : 'cosmetic.bundle.create', subjectKind: 'cosmetic_bundle', subjectId: saved.id, summary: `${id ? 'Updated' : 'Created'} the decoration bundle ${title}` })
    return { id: saved.id }
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, statusMessage: 'This slug is already in use' })
    throw error
  }
})
