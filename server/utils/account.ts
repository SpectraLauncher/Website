
import { leaveAllChats } from './chat'
import { exec, q } from './db'
import { deleteArchive, r2Delete, useR2 } from './r2'
import { deleteLauncherCloudObjects } from './launcher-cloud-sync'
import { deleteCapeUploadObjects, queueCapeCleanup } from './decoration-capes'

const AVATAR_EXTENSIONS = ['webp', 'png', 'jpg']

export async function deleteAccount(id: string): Promise<void> {
  await deleteCapeUploadObjects(id)
  await deleteLauncherCloudObjects(id)
  await leaveAllChats(id)
  const packs = await q<{ object_key: string | null, pending_key: string | null }>(
    'SELECT object_key, pending_key FROM shares WHERE owner_id = $1', [id])
  for (const { object_key, pending_key } of packs) {
    if (object_key) await deleteArchive(object_key)
    if (pending_key) await deleteArchive(pending_key)
  }
  const r2 = useR2()
  if (r2) {
    for (const ext of AVATAR_EXTENSIONS) await r2Delete(r2, `avatars/${id}.${ext}`)
  }

  await exec('DELETE FROM shares WHERE owner_id = $1', [id])
  await exec('DELETE FROM "user" WHERE id = $1', [id])
  queueCapeCleanup()
}
