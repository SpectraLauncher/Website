// Give a claimed project to the person who claimed it. Admin only: a moderator
// checks the proof, but handing somebody else's project away is not theirs to do.
export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)

  const report = await reportById(String(getRouterParam(event, 'id') ?? ''))
  if (!report?.claim_url || report.item_type !== 'project' || !report.reporter_id) {
    throw createError({ statusCode: 404, statusMessage: 'no such claim' })
  }
  if (report.status !== 'open') throw createError({ statusCode: 409, statusMessage: 'this claim is already closed' })

  // The proof check is the default; an admin who checked it another way says so.
  const body = await readBody<{ force?: unknown, note?: unknown }>(event) ?? {}
  if (report.claim_found !== true && body.force !== true) {
    throw createError({ statusCode: 409, statusMessage: 'the code was not found at the linked page' })
  }

  const project = await projectByIdOrSlug(report.item_id)
  if (!project) throw createError({ statusCode: 404, statusMessage: 'no such project' })

  const claimant = report.reporter_id
  const previousOwner = project.owner_id
  await transferProjectToUser(project.id, claimant)

  const note = String(body.note ?? '').trim().slice(0, MAX_REPORT_BODY)
  const closed = await closeReport({ id: report.id, status: 'resolved', note, moderatorId: admin.id })
  if (note) await postMessage({ reportId: report.id, authorId: admin.id, staff: true, body: note, status: 'resolved' })

  await recordStaffAction({
    actor: admin,
    action: 'project.transfer',
    subjectKind: 'project',
    subjectId: project.id,
    summary: `${project.title || project.slug} → claimant`,
    meta: { reportId: report.id, from: previousOwner ?? project.org_id, to: claimant, forced: report.claim_found !== true },
  })

  await notify({ userId: claimant, kind: 'project_transferred', actorId: admin.id, projectId: project.id })
  if (previousOwner && previousOwner !== claimant) {
    await notify({ userId: previousOwner, kind: 'project_transferred', actorId: admin.id, projectId: project.id })
  }

  return { report: publicReport(closed, await reportTarget(closed)) }
})
