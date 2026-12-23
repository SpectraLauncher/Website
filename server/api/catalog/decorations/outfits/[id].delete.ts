export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  const user = await requireUser(event)
  await exec('DELETE FROM cosmetic_outfit WHERE user_id = $1 AND id = $2', [user.id, getRouterParam(event, 'id')])
  return { ok: true }
})
