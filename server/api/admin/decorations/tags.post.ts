import { DECORATION_TAGS, decorationTags } from '../../../../shared/utils/decorations'

export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const body = await readBody<{ projectId?: unknown, tags?: unknown }>(event)
  const tags = decorationTags(body?.tags)
  if (typeof body?.projectId !== 'string' || !Array.isArray(body.tags) || tags.length !== body.tags.length) throw createError({ statusCode: 400, statusMessage: `Choose tags from: ${DECORATION_TAGS.map(tag => tag.id).join(', ')}` })
  const project = await one<{ title: string }>(`UPDATE project SET meta = jsonb_set(meta, '{tags}', $2::jsonb), updated = $3 WHERE id = $1 AND type = 'cosmetic' RETURNING title`, [body.projectId, JSON.stringify(tags), Date.now()])
  if (!project) throw createError({ statusCode: 404, statusMessage: 'Decoration not found' })
  await recordStaffAction({ actor: admin, action: 'cosmetic.tags', subjectKind: 'project', subjectId: body.projectId, summary: `Tagged ${project.title}: ${tags.join(', ') || 'no tags'}` })
  return { tags }
})
