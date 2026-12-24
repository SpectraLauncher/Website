export default defineEventHandler(async (event) => {
  const user = await requireAdmin(event)

  const id = cleanModId(getRouterParam(event, 'id', { decode: true }))
  if (!id) throw createError({ statusCode: 400, statusMessage: 'bad mod id' })

  if (await exec('DELETE FROM mod_side WHERE mod_id = $1', [id])) {
    await recordStaffAction({ actor: user, action: 'mod-side.delete', subjectKind: 'mod', subjectId: id, summary: id })
  }

  return { mods: await listModSides() }
})
