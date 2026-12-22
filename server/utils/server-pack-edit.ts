import type { H3Event } from 'h3'
import { removeObjects, unusedFileKeys, versionById, type FileRow } from './catalog'
import { contentKey, hashContent, isQuarantined, MAX_CONTENT_BYTES, moveContent, storeContent, type StoredContent } from './content-store'
import { exec, inTransaction, one } from './db'
import { isMalicious, judge, scanArchive, type Finding } from './file-scan'
import { newId } from './ids'
import { modgradeIndex, refuseModgradeMalware } from './modgrade-feed'
import { serverPackDependencies } from './mrpack'
import { editableProject } from './project-rights'
import { findingDecisions } from './scan-queue'
import { isLinkable } from '../../shared/utils/catalog-types'

export async function editableServerPack(event: H3Event) {
  const { project, user } = await editableProject(event, 'upload_version')
  const version = await versionById(String(getRouterParam(event, 'version') ?? ''))
  if (project.type !== 'modpack' || project.approved === null || !isLinkable(project.status)
    || version?.project_id !== project.id || version.awaiting_scan) {
    throw createError({ statusCode: 404, statusMessage: 'no published modpack version' })
  }
  return { project, version, user }
}

export async function checkServerPackEdit(projectId: string, filename: string, bytes: Uint8Array) {
  if (!bytes.length) throw createError({ statusCode: 400, statusMessage: 'empty server pack' })
  if (bytes.length > MAX_CONTENT_BYTES) throw createError({ statusCode: 413, statusMessage: 'server pack is too large' })

  const dependencies = serverPackDependencies(bytes, filename)
  const file = hashContent(bytes, filename)
  if (await one('SELECT 1 FROM version_file WHERE sha512 = $1 AND malicious LIMIT 1', [file.sha512])) {
    throw createError({ statusCode: 422, statusMessage: 'Server pack did not pass the scan' })
  }
  await refuseModgradeMalware([file], dependencies)
  const result = scanArchive(bytes, await modgradeIndex(), { serverPack: true })
  const decisions = await findingDecisions(projectId)
  if (judge(result.verdict, result.findings, decisions) !== 'clean' || isMalicious(result.findings, decisions)) {
    throw createError({ statusCode: 422, statusMessage: 'Server pack did not pass the scan' })
  }
  return { file, findings: result.findings }
}

export async function currentServerPack(versionId: string) {
  return await one<FileRow>(
    'SELECT * FROM version_file WHERE version_id = $1 AND is_server_pack',
    [versionId],
  )
}

interface CheckedServerPack {
  file: StoredContent
  findings: Finding[]
  bytes: Uint8Array
}

export async function updateVersionServerPack(projectId: string, versionId: string, expectedId: string | null, replacement?: CheckedServerPack) {
  const storedObjects: Array<{ object_key: string, sha512: string }> = []
  try {
    return await inTransaction(async (client) => {
      // Take locks in the same order as version publication.
      const owner = await one<{ status: string }>(
        `SELECT status FROM project WHERE id = $1 AND type = 'modpack' AND approved IS NOT NULL FOR SHARE`,
        [projectId], client)
      const version = owner && isLinkable(owner.status) && await one(
        'SELECT id FROM version WHERE id = $1 AND project_id = $2 AND NOT held AND NOT awaiting_scan FOR UPDATE',
        [versionId, projectId], client)
      if (!version) throw createError({ statusCode: 404, statusMessage: 'no published modpack version' })

      const current = await one<FileRow & { scan_verdict: string | null }>(
        'SELECT * FROM version_file WHERE version_id = $1 AND is_server_pack FOR UPDATE',
        [versionId], client)
      const file = replacement?.file
      if (current && file?.sha512 === current.sha512 && file.filename === current.filename
        && current.scan_verdict === 'clean' && !current.malicious && !isQuarantined(current.object_key)) return current
      if ((current?.id ?? null) !== expectedId) {
        throw createError({ statusCode: 409, statusMessage: 'The server pack has changed. Refresh and try again.' })
      }

      if (file && await one(
        `SELECT 1 FROM version_file
         WHERE version_id = $1 AND NOT is_server_pack AND (lower(filename) = lower($2) OR sha512 = $3)`,
        [versionId, file.filename, file.sha512], client)) {
        throw createError({ statusCode: 409, statusMessage: 'The client and server packs must be different files with different names' })
      }
      if (current) {
        await exec('DELETE FROM version_file WHERE id = $1 AND is_server_pack', [current.id], client)
        storedObjects.push(current)
      }
      if (!replacement || !file) return null

      // The upload has already passed the scan. Use the same storage promotion
      // as the scan worker, before exposing the new row to download clients.
      const stored = await storeContent(replacement.bytes, file.filename)
      const publicKey = contentKey(file.sha512, file.filename)
      if (isQuarantined(stored.key)) {
        storedObjects.push({ object_key: stored.key, sha512: file.sha512 })
        if (!await moveContent(stored.key, publicKey)) {
          throw createError({ statusCode: 503, statusMessage: 'The scanned server pack could not be published' })
        }
        storedObjects.push({ object_key: publicKey, sha512: file.sha512 })
      }

      const attached = await one<FileRow>(
        `INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary,
           is_server_pack, object_key, created, scan_verdict, scan_findings, scanned_at)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE, TRUE, $7, $8, 'clean', $9, $8)
         ON CONFLICT DO NOTHING RETURNING *`,
        [newId(), versionId, file.filename, file.size, file.sha1, file.sha512, publicKey, Date.now(),
          JSON.stringify(replacement.findings)], client)
      if (!attached) throw createError({ statusCode: 409, statusMessage: 'The server pack has changed. Refresh and try again.' })
      return attached
    })
  }
  finally {
    await unusedFileKeys(storedObjects, false).then(removeObjects)
      .catch(error => console.error('[catalog] server pack cleanup', error))
  }
}
