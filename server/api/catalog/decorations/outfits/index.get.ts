export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  return { outfits: await q('SELECT id, name, wear, settings, created FROM cosmetic_outfit WHERE user_id = $1 ORDER BY created, id', [user.id]) }
})
