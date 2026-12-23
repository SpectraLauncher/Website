// Anonymous, like telemetry, but sent only when the player clicks to send it.
// The launcher removes names, keys and paths before the report leaves the computer.
export default defineEventHandler(async (event) => {
  if (Number(getHeader(event, 'content-length') ?? 0) > MAX_REPORT_BYTES * 6) {
    throw createError({ statusCode: 413, statusMessage: 'the report is too large' })
  }

  const body = await readBody<Record<string, unknown>>(event)
  const text = (value: unknown) => typeof value === 'string' ? value.replaceAll('\0', '') : ''
  const report = text(body?.report)
  const log = text(body?.log)
  if (Math.max(Buffer.byteLength(report), Buffer.byteLength(log)) > MAX_REPORT_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'the report is too large' })
  }
  if (!isCrashReport(report)) {
    throw createError({ statusCode: 400, statusMessage: 'report must be a Minecraft crash report' })
  }

  const label = (value: unknown, max: number) => clampStr(value, max)?.replaceAll('\0', '') ?? null
  const code = Number.isInteger(body.code) && Math.abs(body.code as number) <= 0x7FFFFFFF ? body.code : null
  const { title, signature } = crashSummary(report)
  const id = newId()

  await exec(
    `INSERT INTO crash_reports (id, created, signature, title, version, os, arch, mc, loader, code, report, log)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [id, Date.now(), signature, title, label(body.version, 32), label(body.os, 16), label(body.arch, 16),
      label(body.mc, 32), label(body.loader, 16), code, report, log || null],
  )

  return { id }
})
