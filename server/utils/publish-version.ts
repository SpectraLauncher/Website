import type { ProjectRow, VersionInput } from './catalog'
import { inTransaction } from './db'
import { serverPackDependencies } from './mrpack'
import { refuseModgradeMalware } from './modgrade-feed'

export interface PublishedFile {
  filename: string
  size: number
  sha1: string
  sha512: string
  primary: boolean
  serverPack?: boolean
  key: string
}

/** A version and its files, checked, created and sent to the scanner: the upload form and an import share it. */
export async function publishVersion(project: ProjectRow, userId: string, body: VersionInput, files: PublishedFile[]) {
  if (!hasVersions(project.type)) throw createError({ statusCode: 400, statusMessage: 'a server has no versions' })
  const [serverPack, extraServerPack] = files.filter(file => file.serverPack)
  if (serverPack) {
    if (project.type !== 'modpack' || extraServerPack) {
      throw createError({ statusCode: 400, statusMessage: 'Only modpacks can have one server pack per version' })
    }
    const serverName = serverPack.filename.toLowerCase()
    if (files.some(file => !file.serverPack && (file.filename.toLowerCase() === serverName || file.sha512 === serverPack.sha512))) {
      throw createError({ statusCode: 400, statusMessage: 'The client and server packs must be different files with different names' })
    }
  }

  // Everything that can still say no says it before the version row exists.
  for (const file of files) {
    const key = await locateContent(file.sha512, file.filename, file.size)
    if (!key) throw createError({ statusCode: 409, statusMessage: 'upload the file again' })
    file.key = key
    await refuseFileOfAnotherProject(project.id, file.sha512)
  }

  // A modpack's file list is what the launcher downloads, so it comes from the
  // pack itself and is checked here, never from the request body.
  const primary = files.find(file => file.primary && !file.serverPack) ?? files.find(file => !file.serverPack)
  const packFiles = primary ? await readModpackFile(primary.key) : null
  if (project.type === 'modpack' && !packFiles) {
    throw createError({ statusCode: 400, statusMessage: 'a modpack version needs its .mrpack file' })
  }
  const serverBody = serverPack ? await readContent(serverPack.key) : null
  if (serverPack && !serverBody) throw createError({ statusCode: 409, statusMessage: 'Upload the server pack again' })
  const serverDependencies = serverPack && serverBody ? serverPackDependencies(serverBody, serverPack.filename) : []
  if (!isDecorationType(project.type)) await refuseModgradeMalware(files, [...(packFiles ?? []), ...serverDependencies])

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
  const { version, attached } = await inTransaction(async (client) => {
    await client.query('SELECT id FROM project WHERE id = $1 FOR UPDATE', [project.id])
    const version = await createVersion(project.id, body, held ? 'review' : awaitingScan ? 'scan' : null, client)
    if (packFiles) await replaceDependencies(version.id, packFiles, client)
    const attached = []
    for (const file of files) attached.push(await attachFile(version.id, file, client))
    return { version, attached }
  })
  // Only once every file is attached: a scan that finished in between would
  // judge the version on part of it.
  for (const row of attached) queueScan(row.id)

  // The follow button collected these people; this is the thing it collected
  // them for. After the files are attached, so nobody is told about a release
  // they cannot download yet.
  if (held) await notifyStaff({ kind: 'project_message', actorId: userId, projectId: project.id })
  else if (!awaitingScan && attached.length) await notifyFollowers(project, { actorId: userId, version: version.number, versionId: version.id })

  return { version, attached }
}
