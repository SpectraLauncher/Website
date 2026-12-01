export default defineEventHandler(async (event) => {
  await requireDecorationAdmin(event)
  await requireAdmin(event)
  return { items: await q(`SELECT c.user_id AS id, u.username, u.name, c.created FROM cosmetic_creator c JOIN "user" u ON u.id = c.user_id ORDER BY c.created DESC`) }
})
