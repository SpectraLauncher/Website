export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  return { mods: await listModSides() }
})
