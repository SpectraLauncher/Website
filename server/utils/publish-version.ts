import type { ProjectRow, VersionInput } from './catalog'

export interface PublishedFile {
  filename: string
  size: number
  sha1: string
  sha512: string
  primary: boolean
  key: string
}

/** A version and its files, checked, created and sent to the scanner: the upload form and an import share it. */
export async function publishVersion(project: ProjectRow, userId: string, body: VersionInput, files: PublishedFile[]) {
  // Everything that can still say no says it before the version row exists.
  for (const file of files) {
    const key = await locateContent(file.sha512, file.filename, file.size)
    if (!key) throw createError({ statusCode: 409, statusMessage: 'upload the file again' })
    file.key = key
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
  if (held) await notifyStaff({ kind: 'project_message', actorId: userId, projectId: project.id })
  else if (!awaitingScan) await notifyFollowers(project, { actorId: userId, version: version.number })

  return { version, attached }
}
