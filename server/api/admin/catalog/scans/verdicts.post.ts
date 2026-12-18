// A moderator's verdict on one scan finding. It holds for this project from now
// on, so the same false alarm does not queue every later version again, and a
// finding called unsafe keeps every file that carries it out of reach.
export default defineEventHandler(async (event) => {
  const moderator = await requireModeration(event)

  const body = await readBody<{ projectId?: unknown, key?: unknown, verdict?: unknown }>(event) ?? {}
  const verdict = body.verdict === 'safe' || body.verdict === 'unsafe' ? body.verdict : body.verdict === null ? null : undefined
  if (verdict === undefined) throw createError({ statusCode: 400, statusMessage: 'unknown verdict' })

  const project = await projectByIdOrSlug(String(body.projectId ?? ''))
  if (!project) throw createError({ statusCode: 404, statusMessage: 'no such project' })

  const key = String(body.key ?? '')
  const finding = Object.values(await projectScans(project.id))
    .flatMap(scan => scan.findings)
    .find(item => item.key === key)
  if (!finding) throw createError({ statusCode: 404, statusMessage: 'no such finding' })
  if (!finding.carries) throw createError({ statusCode: 400, statusMessage: 'this finding is about one upload; release or reject the version instead' })

  await decideFinding(project.id, key, verdict, moderator.id)

  await recordStaffAction({
    actor: moderator,
    action: verdict ? `scan.${verdict}` : 'scan.undecide',
    subjectKind: 'project',
    subjectId: project.id,
    summary: `${project.title || project.slug}: ${finding.code} → ${verdict ?? 'undecided'}`,
    meta: { key },
  })

  return { scans: await projectScans(project.id) }
})
