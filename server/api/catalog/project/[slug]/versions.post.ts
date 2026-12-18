import type { VersionInput } from '../../../../utils/catalog'

interface UploadDescriptor {
  filename?: unknown
  size?: unknown
  sha1?: unknown
  sha512?: unknown
  token?: unknown
  primary?: unknown
}

// A version and its file in one request. Splitting them left half-made versions
// behind whenever the second call failed, and a version with no file is one
// nobody can install and no moderator can review.
export default defineEventHandler(async (event) => {
  const { project, user } = await editableProject(event, 'upload_version')

  await requireHeadroom(project.id, 'versionsPerProject', project.owner_id ?? user.id)
  await requireHeadroom(project.id, 'versionsPerDay', project.owner_id ?? user.id)

  const body = await readBody<VersionInput & { files?: UploadDescriptor[] }>(event) ?? {}
  const uploads = Array.isArray(body.files) ? body.files : []

  const files = uploads.map((upload) => {
    const descriptor = {
      filename: safeFilename(String(upload.filename ?? '')),
      size: Number(upload.size),
      sha1: String(upload.sha1 ?? ''),
      sha512: String(upload.sha512 ?? ''),
    }

    // The signature is what makes the descriptor the server's own words rather
    // than the caller's — see signUpload().
    if (!checkUpload(descriptor, String(upload.token ?? ''))) {
      throw createError({ statusCode: 400, statusMessage: 'upload the file again' })
    }

    return {
      ...descriptor,
      primary: upload.primary !== false,
      key: contentKey(descriptor.sha512, descriptor.filename),
    }
  })

  // Everything that can still say no says it before the version row exists.
  for (const file of files) {
    if (!await contentExists(file.key, file.size)) {
      throw createError({ statusCode: 409, statusMessage: 'upload the file again' })
    }
    await refuseFileOfAnotherProject(project.id, file.sha512)
  }

  // A modpack's file list is what the launcher downloads, so it comes from the
  // pack itself and is checked here, never from the request body.
  const primary = files.find(file => file.primary) ?? files[0]
  const packFiles = primary ? await readModpackFile(primary.key) : null
  if (project.type === 'modpack' && !packFiles) {
    throw createError({ statusCode: 400, statusMessage: 'a modpack version needs its .mrpack file' })
  }

  let held = false
  if (project.type === 'addon') {
    if (!primary) throw createError({ statusCode: 400, statusMessage: 'an addon version needs its file' })

    const manifest = await readAddonFile(primary.key)
    await claimAddonId(project, manifest.id)
    Object.assign(body, addonVersionInput(manifest))

    if (project.approved !== null) {
      const released = await versionsOf(project.id)
      held = newAddonAsks(released.map(v => v.meta), body.meta as Record<string, unknown>).length > 0
    }
  }

  // A live project's release stays out of sight until its files scan clean;
  // settleVersion() lets it out then, or hands it to a moderator.
  const awaitingScan = !held && project.approved !== null && !isDecorationType(project.type)
    && (await platformPolicy()).scanGate
  const version = await createVersion(project.id, body, held ? 'review' : awaitingScan ? 'scan' : null)
  if (packFiles) await replaceDependencies(version.id, packFiles)

  const attached = []
  for (const file of files) attached.push(await attachFile(version.id, file))
  // Only once every file is attached: a scan that finished in between would
  // judge the version on part of it.
  for (const row of attached) queueScan(row.id)

  // The follow button collected these people; this is the thing it collected
  // them for. After the files are attached, so nobody is told about a release
  // they cannot download yet.
  if (held) await notifyStaff({ kind: 'project_message', actorId: user.id, projectId: project.id })
  else if (!awaitingScan) await notifyFollowers(project, { actorId: user.id, version: version.number })

  setResponseStatus(event, 201)
  return { version: shortVersion(version, attached) }
})
