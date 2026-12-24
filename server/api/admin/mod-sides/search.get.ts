export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const query = getQuery(event)
  const text = String(query.q ?? '').trim().slice(0, 100)
  const page = Math.min(Math.max(Math.trunc(Number(query.page)) || 1, 1), 500)

  return query.source === 'spectra' ? spectraMods(text, page) : modrinthMods(text, page)
})
