export default defineEventHandler(async (event) => {
  const { project, version } = await editableServerPack(event)
  const previous = getQuery(event).previous
  const expected = typeof previous === 'string' ? previous || null : (await currentServerPack(version.id))?.id ?? null

  await updateVersionServerPack(project.id, version.id, expected)
  return { file: null }
})
