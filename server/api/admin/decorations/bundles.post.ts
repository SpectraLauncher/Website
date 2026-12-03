import { SLUG_MAX } from '../../../../shared/utils/catalog-slug'

/** Makes a bundle, or changes one when an id is given. */
export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const body = await readBody<{ id?: unknown, slug?: unknown, title?: unknown, summary?: unknown, items?: unknown }>(event)
  const id = typeof body?.id === 'string' && body.id ? body.id : null
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const slug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : ''
  const summary = typeof body?.summary === 'string' ? body.summary.trim() : ''
  const items = Array.isArray(body?.items) ? [...new Set(body.items.filter((item): item is string => typeof item === 'string'))] : null
  if (!title || title.length > 80 || summary.length > 400 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > SLUG_MAX || !items || items.length > 60) {
    throw createError({ statusCode: 400, statusMessage: 'Enter a title, a lowercase slug and up to 60 decorations' })
  }
  const known = await q<{ id: string }>(`SELECT id FROM project WHERE type = 'cosmetic' AND id = ANY($1)`, [items])
  if (known.length !== items.length) throw createError({ statusCode: 400, statusMessage: 'One of the decorations no longer exists' })
  const now = Date.now()
  try {
    const saved = id
      ? await one<{ id: string }>('UPDATE cosmetic_bundle SET slug = $2, title = $3, summary = $4, items = $5, updated = $6 WHERE id = $1 RETURNING id', [id, slug, title, summary, items, now])
      : await one<{ id: string }>(`INSERT INTO cosmetic_bundle (id, slug, title, summary, items, position, created, updated)
          VALUES ($1, $2, $3, $4, $5, (SELECT COALESCE(MAX(position) + 1, 0) FROM cosmetic_bundle), $6, $6) RETURNING id`, [newId(), slug, title, summary, items, now])
    if (!saved) throw createError({ statusCode: 404, statusMessage: 'Bundle not found' })
    await recordStaffAction({ actor: admin, action: id ? 'cosmetic.bundle.update' : 'cosmetic.bundle.create', subjectKind: 'cosmetic_bundle', subjectId: saved.id, summary: `${id ? 'Updated' : 'Created'} the decoration bundle ${title}` })
    return { id: saved.id }
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, statusMessage: 'This slug is already in use' })
    throw error
  }
})
