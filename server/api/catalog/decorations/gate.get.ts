export default defineEventHandler(async (event) => {
  await requireDecorationsRead(event)
  return { ok: true }
})
