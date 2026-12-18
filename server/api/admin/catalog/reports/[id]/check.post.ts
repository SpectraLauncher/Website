// Look at the claimant's proof again: they may have added the code after
// filing, or taken it down since.
export default defineEventHandler(async (event) => {
  await requireModeration(event)

  const report = await reportById(String(getRouterParam(event, 'id') ?? ''))
  if (!report?.claim_url || !report.reporter_id) throw createError({ statusCode: 404, statusMessage: 'no such claim' })

  const found = await checkProof(report.claim_url, claimCode(report.reporter_id, report.item_id))
  const updated = await recordClaimCheck(report.id, found)
  return { report: publicReport(updated, await reportTarget(updated)) }
})
