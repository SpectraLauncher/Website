export default defineEventHandler(async (event) => {
  const { project, version, user } = await editableServerPack(event)
  rateLimit(event, { key: `version-upload:${user.id}`, limit: 30, windowMs: 60_000 })

  const query = getQuery(event)
  const expected = typeof query.previous === 'string' ? query.previous || null : (await currentServerPack(version.id))?.id ?? null
  const bytes = await readRawBody(event, false)
  if (!bytes?.length) throw createError({ statusCode: 400, statusMessage: 'empty server pack' })

  const filename = safeFilename(String(query.filename ?? 'file'))
  const scanned = await checkServerPackEdit(project.id, filename, bytes)
  await refuseFileOfAnotherProject(project.id, scanned.file.sha512)
  const result = await updateVersionServerPack(project.id, version.id, expected, { ...scanned, bytes })
  return { file: result ? publicFile(result) : null }
})
