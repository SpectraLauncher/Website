
import { scanArchive } from './file-scan'
import { exec, one, q } from './db'
import { enqueue } from './queue'
import { readContent } from './content-store'
import { projectByIdOrSlug, refreshProjectFacets } from './catalog'
import { platformPolicy } from './platform-policy'
import { notifyFollowers, notifyStaff } from './project-notify'

export interface FlaggedFile {
  id: string
  filename: string
  verdict: string
  findings: Array<{ code: string, severity: string, detail: string }>
  scannedAt: number | null
  projectId: string
  projectTitle: string
  versionNumber: string
}

// Scanning happens off the request: a 200 MB jar takes seconds to walk and the
// person uploading it should not be the one waiting.
export function queueScan(fileId: string) {
  return enqueue('scan', { fileId })
}

export async function scanFile(fileId: string): Promise<void> {
  const file = await one<{ id: string, object_key: string, filename: string }>(
    'SELECT id, object_key, filename FROM version_file WHERE id = $1',
    [fileId],
  )
  if (!file) return

  const body = await readContent(file.object_key)
  const result = body
    ? scanArchive(body)
    : { verdict: 'unreadable', findings: [{ code: 'missing', severity: 'medium', detail: 'the stored object could not be read back' }] }

  await store(fileId, result.verdict, result.findings)
  await settleVersion(fileId)
}

/**
 * After a scan, decide whether the file's version may be seen.
 *
 * A version held only for its scan goes out once every file is clean. Any other
 * verdict puts it in front of a moderator, and that includes a version already
 * out: a rescan that flags it takes it back down.
 */
export async function settleVersion(fileId: string): Promise<void> {
  const state = await one<{ id: string, project_id: string, pending: number, dirty: number }>(
    `SELECT v.id, v.project_id,
            count(*) FILTER (WHERE f.scan_verdict IS NULL)::int AS pending,
            count(*) FILTER (WHERE f.scan_verdict <> 'clean')::int AS dirty
     FROM version v JOIN version_file f ON f.version_id = v.id
     WHERE v.id = (SELECT version_id FROM version_file WHERE id = $1)
     GROUP BY v.id`, [fileId])
  if (!state) return

  const gate = (await platformPolicy()).scanGate

  if (gate && state.dirty) {
    const held = await one(
      `UPDATE version SET held = TRUE, awaiting_scan = FALSE
       WHERE id = $1 AND (awaiting_scan OR NOT held) RETURNING id`, [state.id])
    if (!held) return
    await refreshProjectFacets(state.project_id)
    const project = await projectByIdOrSlug(state.project_id)
    if (project) await notifyStaff({ kind: 'project_message', actorId: project.owner_id ?? '', projectId: project.id })
    return
  }

  if (gate && state.pending) return

  // The condition is what makes this safe to run from two scans finishing at
  // once: only the one that flips the row tells the followers.
  const released = await one<{ number: string }>(
    `UPDATE version SET held = FALSE, awaiting_scan = FALSE
     WHERE id = $1 AND awaiting_scan RETURNING number`, [state.id])
  if (!released) return
  await refreshProjectFacets(state.project_id)
  const project = await projectByIdOrSlug(state.project_id)
  if (project) await notifyFollowers(project, { actorId: project.owner_id ?? '', version: released.number })
}

function store(fileId: string, verdict: string, findings: unknown) {
  return exec(
    `UPDATE version_file SET scan_verdict = $2, scan_findings = $3, scanned_at = $4
     WHERE id = $1`,
    [fileId, verdict, JSON.stringify(findings), Date.now()],
  )
}

export async function flaggedFiles(limit = 50): Promise<FlaggedFile[]> {
  const rows = await q<{
    id: string
    filename: string
    scan_verdict: string
    scan_findings: unknown
    scanned_at: string | number | null
    project_id: string
    title: string
    number: string
  }>(
    `SELECT f.id, f.filename, f.scan_verdict, f.scan_findings, f.scanned_at,
            p.id AS project_id, p.title, v.number
     FROM version_file f
     JOIN version v ON v.id = f.version_id
     JOIN project p ON p.id = v.project_id
     WHERE f.scan_verdict IS NOT NULL AND f.scan_verdict <> 'clean'
     ORDER BY f.scanned_at DESC NULLS LAST
     LIMIT $1`,
    [limit],
  )

  return rows.map(row => ({
    id: row.id,
    filename: row.filename,
    verdict: row.scan_verdict,
    findings: Array.isArray(row.scan_findings) ? row.scan_findings as FlaggedFile['findings'] : [],
    scannedAt: row.scanned_at === null ? null : Number(row.scanned_at),
    projectId: row.project_id,
    projectTitle: row.title,
    versionNumber: row.number,
  }))
}

export async function projectScans(projectId: string) {
  const rows = await q<{ id: string, scan_verdict: string | null, scan_findings: unknown, scanned_at: string | number | null }>(
    `SELECT f.id, f.scan_verdict, f.scan_findings, f.scanned_at
     FROM version_file f JOIN version v ON v.id = f.version_id
     WHERE v.project_id = $1`,
    [projectId],
  )
  return Object.fromEntries(rows.map(row => [row.id, {
    verdict: row.scan_verdict,
    findings: Array.isArray(row.scan_findings) ? row.scan_findings as FlaggedFile['findings'] : [],
    scannedAt: row.scanned_at === null ? null : Number(row.scanned_at),
  }]))
}

export async function unscannedCount(): Promise<number> {
  const row = await one<{ n: number }>(
    'SELECT count(*)::int AS n FROM version_file WHERE scan_verdict IS NULL')
  return row?.n ?? 0
}

// A project cannot be published while a file on it is flagged or unexamined.
// This is the whole point of scanning: the queue has to be able to say no.
export async function blockingScanIssues(projectId: string): Promise<number> {
  const row = await one<{ n: number }>(
    `SELECT count(*)::int AS n
     FROM version_file f JOIN version v ON v.id = f.version_id
     WHERE v.project_id = $1 AND (f.scan_verdict IS NULL OR f.scan_verdict <> 'clean')`,
    [projectId],
  )
  return row?.n ?? 0
}

// Files that predate scanning. Nothing enqueues them on its own, so without a
// backfill an existing catalog sits at "never looked at" forever — and that
// state blocks publishing, which would make the first moderation action after
// the deploy fail for no visible reason.
export async function queueUnscanned(limit = 500): Promise<number> {
  const rows = await q<{ id: string }>(
    'SELECT id FROM version_file WHERE scan_verdict IS NULL LIMIT $1',
    [limit],
  )

  for (const row of rows) await queueScan(row.id)
  return rows.length
}
