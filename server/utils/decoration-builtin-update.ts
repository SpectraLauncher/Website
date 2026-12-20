import { usePool } from './db'
import { newId } from './ids'
import { validateDecorationBundle } from './decoration-bundle'

export const WISP_ASSET_REVISION = '1'

export async function updateBuiltinWisp(projectId: string, files: Record<string, unknown>) {
  const client = await usePool().connect()
  try {
    await client.query('BEGIN')
    const project = (await client.query<{ slug: string, meta: Record<string, any> }>(
      `SELECT slug, meta FROM project WHERE id = $1 AND type = 'cosmetic' AND meta->>'builtinId' = 'wisp' FOR UPDATE`, [projectId])).rows[0]
    if (!project || project.meta.builtinAssetsCustom === true || String(project.meta.builtinAssetRevision) === WISP_ASSET_REVISION) {
      await client.query('COMMIT')
      return
    }
    const latest = (await client.query<{ content: Buffer, created: string }>(
      `SELECT b.content, v.created FROM version v JOIN version_file f ON f.version_id = v.id AND f.is_primary
       JOIN cosmetic_blob b ON b.sha512 = f.sha512 WHERE v.project_id = $1 ORDER BY v.created DESC LIMIT 1`, [projectId])).rows[0]
    const previous = latest ? JSON.parse(latest.content.toString()) : {}
    const parsed = await validateDecorationBundle({ ...previous, format: 1, slot: 'companion', allowOutline: false, files: { ...previous.files, ...files } })
    const count = (await client.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM version WHERE project_id = $1', [projectId])).rows[0]!.n
    const version = newId(), number = `1.0.${count}`, now = Math.max(Date.now(), Number(latest?.created ?? 0) + 1)
    await client.query('INSERT INTO version (id, project_id, number, name, channel, meta, created) VALUES ($1,$2,$3,$3,\'release\',$4,$5)', [version, projectId, number, JSON.stringify({ format: 'spectra-cosmetic', slot: 'companion' }), now])
    await client.query('INSERT INTO cosmetic_blob (sha512, content, created) VALUES ($1,$2,$3) ON CONFLICT (sha512) DO NOTHING', [parsed.sha512, parsed.content, now])
    await client.query('INSERT INTO version_file (id, version_id, filename, size, sha1, sha512, is_primary, object_key, created) VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8)', [newId(), version, `${project.slug}-${number}.spectra-cosmetic`, parsed.content.length, parsed.sha1, parsed.sha512, `cosmetics:${parsed.sha512}`, now])
    await client.query('UPDATE project SET meta = meta || $2::jsonb, updated = $3 WHERE id = $1', [projectId, JSON.stringify({ builtinAssetRevision: WISP_ASSET_REVISION, assetFiles: Object.keys(parsed.bundle.files), channels: parsed.bundle.files['channels.json'], allowOutline: false }), now])
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally { client.release() }
}
