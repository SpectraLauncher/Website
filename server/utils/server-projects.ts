import { LINKABLE_STATUSES } from '../../shared/utils/catalog-types'
import { cleanServer, type PublicServer, type ServerInfo, type ServerPack } from '../../shared/utils/server-project'
import type { ProjectRow } from './catalog'
import { metricDay } from './attribution'
import { exec, one, q } from './db'
import { pingServer } from './server-ping'

const CHECK_EVERY = 5 * 60_000
const BATCH = 40
const AT_ONCE = 10
// One lost packet is not a server that is down.
const OFFLINE_AFTER = 3
const PLAYS_DAYS = 14

const PROBLEMS = {
  address: 'that is not a server address',
  bedrock: 'that is not a Bedrock server address',
  region: 'unknown region',
  recommended: 'pick the version players should join with',
}

const packQuery = `SELECT v.id AS "versionId", v.number, p.slug, p.title, p.icon,
    v.game_versions AS "gameVersions", v.loaders,
    (SELECT f.id FROM version_file f WHERE f.version_id = v.id AND f.is_primary AND NOT f.malicious
       AND f.object_key NOT LIKE 'quarantine/%' LIMIT 1) AS "fileId"
  FROM version v JOIN project p ON p.id = v.project_id
  WHERE v.id = ANY($1) AND p.type = 'modpack' AND p.status = ANY($2) AND NOT v.held`

export async function checkServer(input: unknown, known: string[] = []): Promise<{ server: ServerInfo, versions: string[] }> {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const server = cleanServer(body)
  if (typeof server === 'string') throw createError({ statusCode: 400, statusMessage: PROBLEMS[server] })

  let versions = Array.isArray(body.gameVersions)
    ? [...new Set(body.gameVersions.filter((v): v is string => typeof v === 'string' && /^[\w. -]{1,40}$/.test(v)))].slice(0, 200)
    : known
  if (server.packVersion) {
    const pack = await one<ServerPack>(packQuery, [[server.packVersion], LINKABLE_STATUSES])
    if (!pack) throw createError({ statusCode: 400, statusMessage: 'the modpack version has to be public here' })
    versions = pack.gameVersions
  }
  else if (server.recommended && !versions.includes(server.recommended)) {
    throw createError({ statusCode: 400, statusMessage: 'the recommended version has to be one of the supported ones' })
  }
  return { server, versions }
}

export async function saveServer(project: ProjectRow, input: unknown): Promise<void> {
  if (project.type !== 'server') throw createError({ statusCode: 400, statusMessage: 'only a server has an address' })
  const { server, versions } = await checkServer(input, project.game_versions)

  const now = Date.now()
  await exec(
    `UPDATE project SET meta = meta || jsonb_build_object('server', $2::jsonb), game_versions = $3, updated = $4 WHERE id = $1`,
    [project.id, JSON.stringify(server), versions, now])
  await exec(
    `INSERT INTO server_status (project_id, address) VALUES ($1, $2)
     ON CONFLICT (project_id) DO UPDATE SET address = EXCLUDED.address, checked = 0, seen = 0, failures = 0,
       players = 0, max = 0, version = '', motd = ''
     WHERE server_status.address <> EXCLUDED.address`,
    [project.id, server.address])
}

export function serverInfo(project: { type: string, meta?: Record<string, unknown> | null }): ServerInfo | null {
  return project.type === 'server' ? (project.meta?.server as ServerInfo | undefined) ?? null : null
}

interface StatusRow {
  project_id: string
  checked: string | number
  seen: string | number
  failures: number
  players: number
  max: number
  version: string
  motd: string
}

export async function serversOf(projects: ProjectRow[]): Promise<Map<string, PublicServer>> {
  const known = projects.flatMap((project) => {
    const info = serverInfo(project)
    return info ? [{ id: project.id, info }] : []
  })
  if (!known.length) return new Map()

  const packIds = known.flatMap(entry => entry.info.packVersion ?? [])
  const ids = known.map(entry => entry.id)
  const [rows, packs, plays] = await Promise.all([
    q<StatusRow>(`SELECT project_id, checked, seen, failures, players, max, version, motd
      FROM server_status WHERE project_id = ANY($1) AND checked > 0`, [ids]),
    packIds.length ? q<ServerPack>(packQuery, [packIds, LINKABLE_STATUSES]) : [],
    q<{ project_id: string, n: number }>(`SELECT project_id, SUM(downloads)::int AS n FROM project_metric
      WHERE project_id = ANY($1) AND day > $2 GROUP BY project_id`,
    [ids, metricDay(Date.now() - PLAYS_DAYS * 86_400_000)]),
  ])

  return new Map(known.map(({ id, info }) => {
    const row = rows.find(entry => entry.project_id === id)
    const online = Boolean(row && Number(row.seen) > 0 && row.failures < OFFLINE_AFTER)
    return [id, {
      ...info,
      plays: plays.find(entry => entry.project_id === id)?.n ?? 0,
      pack: packs.find(pack => pack.versionId === info.packVersion) ?? null,
      status: row
        ? { online, players: online ? row.players : 0, max: row.max, version: row.version, motd: row.motd, checked: Number(row.checked) }
        : null,
    }]
  }))
}

export async function pingDueServers(ping = pingServer): Promise<number> {
  // Claimed by moving the date first, so two replicas never ask the same server.
  const due = await q<{ project_id: string, address: string }>(
    `UPDATE server_status SET checked = $1 WHERE project_id IN (
       SELECT s.project_id FROM server_status s JOIN project p ON p.id = s.project_id
       WHERE s.checked < $2 AND (p.status = ANY($3) OR p.status = 'pending')
       ORDER BY s.checked LIMIT $4 FOR UPDATE OF s SKIP LOCKED
     ) RETURNING project_id, address`,
    [Date.now(), Date.now() - CHECK_EVERY, LINKABLE_STATUSES, BATCH])

  const waiting = [...due]
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let server = waiting.shift(); server; server = waiting.shift()) {
      const answer = await ping(server.address).catch(() => null)
      if (answer) {
        await exec(
          `UPDATE server_status SET seen = $3, failures = 0, players = $4, max = $5, version = $6, motd = $7
           WHERE project_id = $1 AND address = $2`,
          [server.project_id, server.address, Date.now(), answer.players, answer.max, answer.version, answer.motd])
      }
      else {
        await exec('UPDATE server_status SET failures = failures + 1 WHERE project_id = $1 AND address = $2',
          [server.project_id, server.address])
      }
    }
  }))
  return due.length
}
