import { BUILTIN_DECORATIONS } from '../../../../shared/utils/decorations'

/** Title and summary any time; the address only while it is a draft, so no link to it breaks. */
export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const id = String(getRouterParam(event, 'id') ?? '')
  const body = await readBody<{ title?: unknown, summary?: unknown, slug?: unknown }>(event)
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const summary = typeof body?.summary === 'string' ? body.summary.trim() : ''
  const slug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : ''
  if (!title || title.length > 80 || !summary || summary.length > 400 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 64) {
    throw createError({ statusCode: 400, statusMessage: 'Enter a title, summary and a lowercase slug' })
  }

  const project = await one<{ slug: string, status: string, builtin: string | null }>(
    `SELECT slug, status, meta->>'builtinId' AS builtin FROM project WHERE id = $1 AND type = 'cosmetic'`, [id])
  if (!project) throw createError({ statusCode: 404, statusMessage: 'Decoration not found' })
  if (slug !== project.slug && (project.status === 'published' || project.builtin)) {
    throw createError({ statusCode: 409, statusMessage: 'The address of a published or built-in decoration stays as it is' })
  }
  if (slug !== project.slug && BUILTIN_DECORATIONS.some(item => item.slug === slug)) {
    throw createError({ statusCode: 409, statusMessage: 'This slug is already in use' })
  }

  try {
    await exec('UPDATE project SET title = $2, summary = $3, slug = $4, updated = $5 WHERE id = $1', [id, title, summary, slug, Date.now()])
  }
  catch (error) {
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, statusMessage: 'This slug is already in use' })
    throw error
  }
  await recordStaffAction({ actor: admin, action: 'cosmetic.edit', subjectKind: 'project', subjectId: id, summary: `Edited the decoration ${title}` })
  return { title, summary, slug }
})
