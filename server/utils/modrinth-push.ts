import type { ProjectRow } from './catalog'
import { filesOf, versionById } from './catalog'
import { readContent } from './content-store'
import { exec, one, q } from './db'
import { MODRINTH_API, MODRINTH_USER_AGENT } from './modrinth-api'

export interface ModrinthDependency {
  project_id: string
  version_id: string | null
  dependency_type: string
}

/**
 * What the version needs, in Modrinth's ids. A dependency Modrinth has never
 * heard of is left out rather than refused: the version is still the author's to
 * publish, and the count tells them what to add by hand.
 */
export async function modrinthDependencies(versionId: string) {
  const rows = await q<{ kind: string, project: string | null, version: string | null, external: { source?: string, projectId?: string, versionId?: string } | null }>(
    `SELECT d.kind, pl.modrinth_id AS project, mv.modrinth_id AS version, d.external
     FROM version_dependency d
     LEFT JOIN version dv ON dv.id = d.depends_on
     LEFT JOIN modrinth_link pl ON pl.project_id = COALESCE(d.project_id, dv.project_id)
     LEFT JOIN modrinth_version mv ON mv.version_id = d.depends_on
     WHERE d.version_id = $1`, [versionId])

  const dependencies: ModrinthDependency[] = []
  for (const row of rows) {
    if (row.external?.source === 'modrinth' && row.external.projectId) {
      dependencies.push({ project_id: row.external.projectId, version_id: row.external.versionId ?? null, dependency_type: row.kind })
    }
    else if (row.project) {
      dependencies.push({ project_id: row.project, version_id: row.version, dependency_type: row.kind })
    }
  }
  return { dependencies, skipped: rows.length - dependencies.length }
}

/** The Modrinth project this one is linked to, and which of its versions are already there. */
export async function modrinthStateOf(projectId: string) {
  const link = await one<{ modrinth_id: string }>('SELECT modrinth_id FROM modrinth_link WHERE project_id = $1', [projectId])
  if (!link) return null
  const versions = await q<{ version_id: string, modrinth_id: string }>(
    `SELECT m.version_id, m.modrinth_id FROM modrinth_version m JOIN version v ON v.id = m.version_id
     WHERE v.project_id = $1 AND m.modrinth_id IS NOT NULL`, [projectId])
  return {
    project: link.modrinth_id,
    versions: Object.fromEntries(versions.map(row => [row.version_id, `https://modrinth.com/project/${link.modrinth_id}/version/${row.modrinth_id}`])),
  }
}

function refuse(statusCode: number, statusMessage: string): never {
  throw createError({ statusCode, statusMessage })
}

export async function pushVersion(project: ProjectRow, versionId: string, token: string) {
  const link = await one<{ modrinth_id: string }>('SELECT modrinth_id FROM modrinth_link WHERE project_id = $1', [project.id])
  if (!link) refuse(409, 'this project is not linked to Modrinth')

  const version = await versionById(versionId)
  if (!version || version.project_id !== project.id) refuse(404, 'no such version')
  if (version.awaiting_scan) refuse(409, 'wait for the malware scan to finish')
  if (await one(`SELECT 1 FROM version_file WHERE version_id = $1 AND scan_verdict IS NOT NULL AND scan_verdict <> 'clean'`, [version.id])) {
    refuse(409, 'a file of this version did not pass the scan')
  }

  // Claimed before the upload, so a second click cannot publish it twice.
  const claimed = await one('INSERT INTO modrinth_version (version_id, created) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1', [version.id, Date.now()])
  if (!claimed) refuse(409, 'this version is already on Modrinth')

  try {
    const files = (await filesOf(version.id)).filter(file => !file.is_server_pack)
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
    const { dependencies, skipped } = await modrinthDependencies(version.id)

    const form = new FormData()
    const parts = files.map((_, i) => `file-${i}`)
    form.append('data', JSON.stringify({
      project_id: link.modrinth_id,
      name: version.name || version.number,
      version_number: version.number,
      changelog: version.changelog,
      version_type: version.channel,
      game_versions: version.game_versions,
      // Modrinth files packs with no loader of their own under "minecraft".
      loaders: version.loaders.length ? version.loaders : ['minecraft'],
      dependencies,
      featured: false,
      file_parts: parts,
      primary_file: parts[0],
    }))
    for (const [i, file] of files.entries()) {
      const body = await readContent(file.object_key)
      if (!body) refuse(503, 'a file of this version cannot be read right now')
      form.append(parts[i]!, new Blob([body]), file.filename)
    }

    const response = await fetch(`${MODRINTH_API}/v2/version`, {
      method: 'POST',
      headers: { 'user-agent': MODRINTH_USER_AGENT, authorization: token },
      body: form,
      signal: AbortSignal.timeout(300_000),
    })
    if (response.status === 401) refuse(409, 'connect your Modrinth account again and allow publishing versions')
    if (response.status === 400) {
      const error = await response.json().catch(() => null) as { description?: string } | null
      refuse(422, `Modrinth refused it: ${error?.description ?? 'invalid version'}`)
    }
    if (!response.ok) refuse(502, `Modrinth answered ${response.status}`)

    const created = await response.json() as { id: string }
    await exec('UPDATE modrinth_version SET modrinth_id = $2 WHERE version_id = $1', [version.id, created.id])
    return { id: created.id, url: `https://modrinth.com/project/${link.modrinth_id}/version/${created.id}`, skippedDependencies: skipped }
  }
  catch (error) {
    await exec('DELETE FROM modrinth_version WHERE version_id = $1 AND modrinth_id IS NULL', [version.id])
    throw error
  }
}
