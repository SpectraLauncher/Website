export default defineEventHandler(async (event) => {
  const viewer = await requireCatalogRead(event)

  const fileId = String(getRouterParam(event, 'fileId') ?? '')
  if (!isPublicId(fileId)) throw createError({ statusCode: 404, statusMessage: 'no such file' })

  const found = await downloadTarget(fileId)
  if (!found || !await visibleProject(found.project, viewer)) {
    throw createError({ statusCode: 404, statusMessage: 'no such file' })
  }
  if (found.version.held && !(viewer && (canModerate(viewer) || await mayProject(found.project, viewer, 'upload_version')))) {
    throw createError({ statusCode: 404, statusMessage: 'no such file' })
  }

  // Not public yet: only a moderator gets it, through a link that expires. The
  // uploader does not, or the link would be theirs to hand out.
  if (isQuarantined(found.file.object_key)) {
    if (!viewer || !canModerate(viewer)) throw createError({ statusCode: 404, statusMessage: 'no such file' })
    const url = await privateContentUrl(found.file.object_key)
    if (!url) throw createError({ statusCode: 501, statusMessage: 'content storage is not configured' })
    return sendRedirect(event, url, 302)
  }

  if (found.file.malicious) throw createError({ statusCode: 404, statusMessage: 'no such file' })
  const url = publicContentUrl(found.file.object_key)
  if (!url) throw createError({ statusCode: 501, statusMessage: 'content storage is not configured' })

  await countDownload(found.version.id, found.project.id)
  await recordDownload(found.project.id).catch(e => console.error('[attribution] download', e))

  return sendRedirect(event, url, 302)
})
