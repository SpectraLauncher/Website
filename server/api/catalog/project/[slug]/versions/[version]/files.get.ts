import { modpackEntries, type PackEntry } from '../../../../../../utils/mrpack'

export default defineEventHandler(async (event) => {
  const viewer = await requireCatalogRead(event)

  const project = await projectByIdOrSlug(String(getRouterParam(event, 'slug') ?? ''))
  const version = project && await visibleProject(project, viewer)
    ? await versionById(String(getRouterParam(event, 'version') ?? ''))
    : undefined
  if (!version || String(version.project_id) !== String(project!.id)) {
    throw createError({ statusCode: 404, statusMessage: 'no such version' })
  }

  const file = await one<{ id: string, object_key: string, pack_tree: PackEntry[] | null }>(
    `SELECT id, object_key, pack_tree FROM version_file
     WHERE version_id = $1 AND NOT is_server_pack AND filename ILIKE '%.mrpack' ORDER BY is_primary DESC LIMIT 1`, [version.id])
  if (!file) return { entries: [] }
  if (file.pack_tree) return { entries: file.pack_tree }

  const body = await readContent(file.object_key)
  const entries = body ? modpackEntries(body) ?? [] : []
  if (body) await exec('UPDATE version_file SET pack_tree = $2 WHERE id = $1', [file.id, JSON.stringify(entries)])
  return { entries }
})
