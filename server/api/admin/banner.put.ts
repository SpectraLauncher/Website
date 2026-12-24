export default defineEventHandler(async (event) => {
  const staff = await requireOwner(event)

  const banner = parseBanner(await readBody(event))
  if (!banner) {
    throw createError({ statusCode: 400, statusMessage: `The banner needs a text of up to ${BANNER_TEXT_MAX} characters and a #rrggbb color` })
  }

  const before = await siteBanner()
  await saveSiteBanner(banner)

  await recordStaffAction({
    actor: staff,
    action: 'platform.banner',
    subjectKind: 'platform',
    summary: banner.enabled ? `banner: ${banner.text}` : 'banner: off',
    meta: { before, after: banner },
  })

  return { banner }
})
