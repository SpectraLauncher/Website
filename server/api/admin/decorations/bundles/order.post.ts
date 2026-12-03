/** Puts the catalog's bundle shelves in the order of `ids`. */
export default defineEventHandler(async (event) => {
  await requireDecorationAdmin(event)
  await requireAdmin(event)
  const body = await readBody<{ ids?: unknown }>(event)
  if (!Array.isArray(body?.ids) || !body.ids.every(id => typeof id === 'string')) throw createError({ statusCode: 400, statusMessage: 'Send the bundle ids in order' })
  await exec(`UPDATE cosmetic_bundle b SET position = o.n FROM unnest($1::text[]) WITH ORDINALITY AS o(id, n) WHERE b.id = o.id`, [body.ids])
  return { ok: true }
})
