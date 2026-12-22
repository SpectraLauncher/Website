
import {
  carriesVerdict,
  decisionOf,
  type Finding,
  findingKey,
  type FindingVerdict,
  globalFindingKey,
  isMalicious,
  judge,
  scanArchive,
  type ScanVerdict,
} from './file-scan'
import { exec, one, q } from './db'
import { enqueue } from './queue'
import { contentKey, dropContent, moveContent, quarantineKey, readContent } from './content-store'
import { projectByIdOrSlug, refreshProjectFacets } from './catalog'
import { platformPolicy } from './platform-policy'
import { notifyFollowers, notifyStaff } from './project-notify'
import { MODGRADE_MALWARE, modgradeIndex } from './modgrade-feed'
import { DECORATION_TYPES, LINKABLE_STATUSES } from '../../shared/utils/catalog-types'

// Decorations are images and models the team checks by eye, not code a game
// runs, so the scanner and its gate leave them alone.
const UNSCANNED_TYPES = DECORATION_TYPES
const MODGRADE_FINDING = JSON.stringify([{ code: MODGRADE_MALWARE }])

export interface FlaggedFile {
  id: string
  filename: string
  verdict: string
  findings: Finding[]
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
  const file = await one<{ object_key: string, sha512: string, project_id: string, is_server_pack: boolean, scan_findings: Finding[] | null }>(
    `SELECT f.object_key, f.sha512, f.scan_findings, f.is_server_pack, v.project_id
     FROM version_file f JOIN version v ON v.id = f.version_id JOIN project p ON p.id = v.project_id
     WHERE f.id = $1 AND p.type <> ALL($2)`,
    [fileId, UNSCANNED_TYPES],
  )
  if (!file) return

  const body = await readContent(file.object_key)
  const known = body ? await modgradeIndex() : undefined
  const result = body
    ? scanArchive(body, known, { serverPack: file.is_server_pack })
    : { verdict: 'unreadable' as const, findings: [{ code: 'missing', severity: 'medium' as const, detail: 'the stored object could not be read back' }] }
  // Only a successful check of these bytes against a feed can clear an old hit.
  const previous = !known && Array.isArray(file.scan_findings)
    ? file.scan_findings.filter(f => f.code === MODGRADE_MALWARE)
    : []
  const findings = [...previous, ...result.findings]

  const decisions = await findingDecisions(file.project_id)
  const verdict = judge(previous.length ? 'flagged' : result.verdict, findings, decisions)
  await store(fileId, file.sha512, verdict, findings, isMalicious(findings, decisions))
  await settleVersion(fileId)
}

export async function findingDecisions(projectId: string): Promise<Map<string, FindingVerdict>> {
  const rows = await q<{ finding_key: string, verdict: FindingVerdict }>(
    `SELECT finding_key, verdict FROM scan_finding_verdict WHERE project_id = $1
     UNION ALL
     SELECT finding_key, verdict FROM scan_finding_verdict_global`, [projectId])
  return new Map(rows.map(row => [row.finding_key, row.verdict]))
}

export type VerdictScope = 'project' | 'global'

/**
 * Record a moderator's verdict on a finding and judge again, from their stored
 * findings, every file it can change: the project's for a project verdict, any
 * project's that carries the same bytes for a global one. Null takes back both.
 * No file is read twice: the findings are already on the row.
 */
export async function decideFinding(
  projectId: string,
  finding: Finding,
  verdict: FindingVerdict | null,
  by: string,
  scope: VerdictScope = 'project',
) {
  const key = findingKey(finding)
  const global = globalFindingKey(finding)

  if (verdict && scope === 'global' && global) {
    await exec(
      `INSERT INTO scan_finding_verdict_global (finding_key, verdict, decided_by, decided_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (finding_key)
       DO UPDATE SET verdict = EXCLUDED.verdict, decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at`,
      [global, verdict, by, Date.now()])
  }
  else if (verdict) {
    await exec(
      `INSERT INTO scan_finding_verdict (project_id, finding_key, verdict, decided_by, decided_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (project_id, finding_key)
       DO UPDATE SET verdict = EXCLUDED.verdict, decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at`,
      [projectId, key, verdict, by, Date.now()])
  }
  else {
    await exec('DELETE FROM scan_finding_verdict WHERE project_id = $1 AND finding_key = $2', [projectId, key])
    if (global) await exec('DELETE FROM scan_finding_verdict_global WHERE finding_key = $1', [global])
  }

  const files = await q<{ id: string, project_id: string, scan_verdict: ScanVerdict, scan_findings: unknown, malicious: boolean }>(
    `SELECT f.id, v.project_id, f.scan_verdict, f.scan_findings, f.malicious
     FROM version_file f JOIN version v ON v.id = f.version_id
     WHERE f.scan_verdict IN ('clean', 'flagged')
       AND (v.project_id = $1 OR ($2::text IS NOT NULL AND f.scan_findings @> jsonb_build_array(jsonb_build_object('sha1', $2::text))))`,
    [projectId, global ? finding.sha1 : null])

  const decisions = new Map<string, Map<string, FindingVerdict>>()
  for (const file of files) {
    if (!decisions.has(file.project_id)) decisions.set(file.project_id, await findingDecisions(file.project_id))
    const findings = Array.isArray(file.scan_findings) ? file.scan_findings as Finding[] : []
    const next = judge('flagged', findings, decisions.get(file.project_id)!)
    const malicious = isMalicious(findings, decisions.get(file.project_id)!)
    if (malicious === file.malicious && next === file.scan_verdict) continue
    await exec(
      'UPDATE version_file SET scan_verdict = $2, malicious = $3 WHERE id = $1 AND scan_findings = $4::jsonb',
      [file.id, next, malicious, JSON.stringify(findings)],
    )
    await settleVersion(file.id)
  }
}

/**
 * After a scan, decide whether the file's version may be seen.
 *
 * A version held only for its scan goes out once every file is clean. Any other
 * verdict puts it in front of a moderator, and that includes a version already
 * out: a rescan that flags it takes it back down.
 */
export async function settleVersion(fileId: string): Promise<void> {
  const versionId = await holdOrRelease(fileId)
  if (versionId) await placeVersion(versionId)
}

async function holdOrRelease(fileId: string): Promise<string | null> {
  const state = await one<{ id: string, project_id: string, pending: number, dirty: number, modgrade: boolean }>(
    `SELECT v.id, v.project_id,
            count(*) FILTER (WHERE f.scan_verdict IS NULL)::int AS pending,
            count(*) FILTER (WHERE f.scan_verdict <> 'clean')::int AS dirty,
            bool_or(f.scan_findings @> $2::jsonb) AS modgrade
     FROM version v JOIN version_file f ON f.version_id = v.id
     WHERE v.id = (SELECT version_id FROM version_file WHERE id = $1)
     GROUP BY v.id`, [fileId, MODGRADE_FINDING])
  if (!state) return null

  const gate = (await platformPolicy()).scanGate

  if (state.modgrade || (gate && state.dirty)) {
    const held = await one(
      `UPDATE version SET held = TRUE, awaiting_scan = FALSE,
              scan_held = CASE WHEN awaiting_scan THEN 'unannounced' ELSE 'announced' END
       WHERE id = $1 AND (awaiting_scan OR NOT held) RETURNING id`, [state.id])
    if (!held) return state.id
    await refreshProjectFacets(state.project_id)
    const project = await projectByIdOrSlug(state.project_id)
    if (project) await notifyStaff({ kind: 'project_message', actorId: project.owner_id ?? '', projectId: project.id })
    return state.id
  }

  if (gate && state.pending) return state.id

  // The condition is what makes this safe to run from two scans finishing at
  // once: only the one that flips the row tells the followers. The joined copy
  // is the row as it was, so a version players already saw is not announced twice.
  const released = await one<{ number: string, announce: boolean }>(
    `UPDATE version v SET held = FALSE, awaiting_scan = FALSE, scan_held = NULL
     FROM version was
     WHERE was.id = v.id AND v.id = $1 AND (v.awaiting_scan OR v.scan_held IS NOT NULL)
       AND NOT EXISTS (
         SELECT 1 FROM version_file f WHERE f.version_id = v.id
           AND (f.scan_findings @> $2::jsonb OR ($3 AND f.scan_verdict IS DISTINCT FROM 'clean'))
       )
     RETURNING v.number, (was.awaiting_scan OR was.scan_held = 'unannounced') AS announce`, [state.id, MODGRADE_FINDING, gate])
  if (!released) return state.id
  await refreshProjectFacets(state.project_id)
  if (!released.announce) return state.id
  const project = await projectByIdOrSlug(state.project_id)
  if (project) await notifyFollowers(project, { actorId: project.owner_id ?? '', version: released.number, versionId: state.id })
  return state.id
}

/**
 * Move each of the version's files to where it belongs now. A file is public
 * once it belongs to a released version of an approved, accessible project.
 * Malicious verdicts override release and approval.
 * Rows that share an object share its fate, so the question is asked per object.
 */
export async function placeVersion(versionId: string): Promise<void> {
  const objects = await q<{ object_key: string, sha512: string, public: boolean }>(
    `SELECT f.object_key, min(f.sha512) AS sha512,
            bool_or(NOT v.held AND p.approved IS NOT NULL AND p.status = ANY($2)
              AND (f.scan_verdict IS NOT NULL OR p.type = ANY($3)))
              AND NOT bool_or(f.malicious) AS public
     FROM version_file f JOIN version v ON v.id = f.version_id JOIN project p ON p.id = v.project_id
     WHERE f.object_key IN (SELECT object_key FROM version_file WHERE version_id = $1)
       AND (f.object_key LIKE 'content/%' OR f.object_key LIKE 'quarantine/%')
     GROUP BY f.object_key`, [versionId, LINKABLE_STATUSES, UNSCANNED_TYPES])

  for (const object of objects) {
    const filename = object.object_key.split('/').pop()!
    const target = object.public ? contentKey(object.sha512, filename) : quarantineKey(object.sha512, filename)
    if (target === object.object_key) continue
    if (!await moveContent(object.object_key, target)) continue
    await exec('UPDATE version_file SET object_key = $2 WHERE object_key = $1', [object.object_key, target])
    await dropContent(object.object_key)
  }
}

export async function placeProject(projectId: string): Promise<void> {
  const versions = await q<{ id: string }>('SELECT id FROM version WHERE project_id = $1', [projectId])
  for (const version of versions) await placeVersion(version.id)
}

function store(fileId: string, sha512: string, verdict: string, findings: unknown, malicious: boolean) {
  return exec(
    `UPDATE version_file SET scan_verdict = $2, scan_findings = $3, scanned_at = $4, malicious = $5
     WHERE id = $1 AND sha512 = $6`,
    [fileId, verdict, JSON.stringify(findings), Date.now(), malicious, sha512],
  )
}

/** Of the hashes a launcher holds, those Spectra recorded as malicious. */
export async function maliciousFiles(hashes: string[], algorithm: 'sha1' | 'sha512'): Promise<string[]> {
  if (!hashes.length) return []
  const column = algorithm === 'sha1' ? 'sha1' : 'sha512'
  // sql-safe: `column` is one of two constants chosen above, never request text
  const rows = await q<{ hash: string }>(
    `SELECT DISTINCT ${column} AS hash FROM version_file WHERE malicious AND ${column} = ANY($1)`, [hashes])
  return rows.map(row => row.hash)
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
  const decisions = await findingDecisions(projectId)
  return Object.fromEntries(rows.map(row => [row.id, {
    verdict: row.scan_verdict,
    findings: (Array.isArray(row.scan_findings) ? row.scan_findings as Finding[] : []).map((finding) => {
      const global = globalFindingKey(finding)
      return {
        ...finding,
        key: findingKey(finding),
        carries: carriesVerdict(finding),
        canDecideGlobally: global !== null,
        decision: decisionOf(finding, decisions) ?? null,
        decidedGlobally: global !== null && decisions.has(global),
      }
    }),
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
     FROM version_file f JOIN version v ON v.id = f.version_id JOIN project p ON p.id = v.project_id
     WHERE v.project_id = $1 AND p.type <> ALL($2) AND (f.scan_verdict IS NULL OR f.scan_verdict <> 'clean')`,
    [projectId, UNSCANNED_TYPES],
  )
  return row?.n ?? 0
}

export async function assertNoModgradeBlocks(projectId: string): Promise<void> {
  const blocked = await one(
    `SELECT 1 FROM version_file f JOIN version v ON v.id = f.version_id
     WHERE v.project_id = $1 AND f.scan_findings @> $2::jsonb LIMIT 1`,
    [projectId, MODGRADE_FINDING],
  )
  if (blocked) throw createError({ statusCode: 409, statusMessage: 'Publication blocked by the malware scanner' })
}

// Files that predate scanning. Nothing enqueues them on its own, so without a
// backfill an existing catalog sits at "never looked at" forever — and that
// state blocks publishing, which would make the first moderation action after
// the deploy fail for no visible reason.
export async function queueUnscanned(limit = 500): Promise<number> {
  const rows = await q<{ id: string }>(
    `SELECT f.id FROM version_file f JOIN version v ON v.id = f.version_id JOIN project p ON p.id = v.project_id
     WHERE f.scan_verdict IS NULL AND p.type <> ALL($2) LIMIT $1`,
    [limit, UNSCANNED_TYPES],
  )

  for (const row of rows) await queueScan(row.id)
  return rows.length
}
