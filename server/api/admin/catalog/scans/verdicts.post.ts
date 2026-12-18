// A moderator's verdict on one scan finding. It holds for this project from now
// on, or with scope 'global' for any project bundling the same bytes, so the
// same false alarm does not queue every later upload again, and a finding
// called unsafe keeps every file that carries it out of reach.
export default defineEventHandler(async (event) => {
  const moderator = await requireModeration(event)

  const body = await readBody<{ projectId?: unknown, key?: unknown, verdict?: unknown, scope?: unknown }>(event) ?? {}
  const verdict = body.verdict === 'safe' || body.verdict === 'unsafe' ? body.verdict : body.verdict === null ? null : undefined
  if (verdict === undefined) throw createError({ statusCode: 400, statusMessage: 'unknown verdict' })
  const scope = body.scope === undefined || body.scope === 'project' ? 'project' : body.scope === 'global' ? 'global' : null
  if (!scope) throw createError({ statusCode: 400, statusMessage: 'unknown scope' })

  const project = await projectByIdOrSlug(String(body.projectId ?? ''))
  if (!project) throw createError({ statusCode: 404, statusMessage: 'no such project' })

  const key = String(body.key ?? '')
  const finding = Object.values(await projectScans(project.id))
    .flatMap(scan => scan.findings)
    .find(item => item.key === key)
  if (!finding) throw createError({ statusCode: 404, statusMessage: 'no such finding' })
  if (!finding.carries) throw createError({ statusCode: 400, statusMessage: 'this finding is about one upload; release or reject the version instead' })
  if (scope === 'global' && !finding.canDecideGlobally) {
    throw createError({ statusCode: 400, statusMessage: 'this finding names no bytes to follow into other projects' })
  }

  await decideFinding(project.id, finding, verdict, moderator.id, scope)

  await recordStaffAction({
    actor: moderator,
    action: verdict ? `scan.${verdict}${scope === 'global' ? '.global' : ''}` : 'scan.undecide',
    subjectKind: 'project',
    subjectId: project.id,
    summary: `${project.title || project.slug}: ${finding.code} → ${verdict ?? 'undecided'}`,
    meta: { key, scope },
  })

  return { scans: await projectScans(project.id) }
})
