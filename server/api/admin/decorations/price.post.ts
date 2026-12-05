import { DECORATION_PRICE_MAX } from '../../../../shared/utils/decorations'

/** Sets what a decoration costs in euro cents; 0 makes it free. Accounts that bought it keep it. */
export default defineEventHandler(async (event) => {
  const admin = await requireDecorationAdmin(event)
  await requireAdmin(event)
  const body = await readBody<{ projectId?: unknown, priceMinor?: unknown }>(event)
  const price = body?.priceMinor
  if (typeof body?.projectId !== 'string' || !Number.isInteger(price) || Number(price) < 0 || Number(price) > DECORATION_PRICE_MAX) throw createError({ statusCode: 400, statusMessage: `Enter a price from 0 to ${DECORATION_PRICE_MAX / 100} EUR` })
  const project = await one<{ title: string }>(`UPDATE project SET meta = jsonb_set(meta, '{priceMinor}', to_jsonb($2::int)), updated = $3 WHERE id = $1 AND type = 'cosmetic' RETURNING title`, [body.projectId, price, Date.now()])
  if (!project) throw createError({ statusCode: 404, statusMessage: 'Decoration not found' })
  forgetGameCatalog()
  await recordStaffAction({ actor: admin, action: 'cosmetic.price', subjectKind: 'project', subjectId: body.projectId, summary: `Priced ${project.title} at ${Number(price) / 100} EUR` })
  return { priceMinor: price }
})
