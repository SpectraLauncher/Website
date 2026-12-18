const MAX_HASHES = 1000

// A launcher sends the hashes of the files it keeps and deletes the ones that
// come back. A file can turn out malicious long after players downloaded it,
// and only this reaches the copies already on their disks.
export default defineEventHandler(async (event) => {
  await requireCatalogRead(event)

  const body = await readBody<{ hashes?: unknown, algorithm?: unknown }>(event) ?? {}
  const algorithm = body.algorithm === 'sha1' ? 'sha1' : body.algorithm === undefined || body.algorithm === 'sha512' ? 'sha512' : null
  if (!algorithm) throw createError({ statusCode: 400, statusMessage: 'algorithm is sha1 or sha512' })

  const hashes = (Array.isArray(body.hashes) ? body.hashes : [])
    .filter((h): h is string => typeof h === 'string')
    .map(h => h.toLowerCase())
    .filter(h => isHash(h, algorithm))

  if (hashes.length > MAX_HASHES) {
    throw createError({ statusCode: 400, statusMessage: `at most ${MAX_HASHES} hashes per request` })
  }

  return { malicious: await maliciousFiles([...new Set(hashes)], algorithm) }
})
