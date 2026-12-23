
import { createHmac } from 'node:crypto'
import type { H3Event } from 'h3'

import { exec, one, q } from './db'
import { clientIp } from './rateLimit'

export function metricDay(at = Date.now()): string {
  return new Date(at).toISOString().slice(0, 10)
}

// Crawlers do not earn anyone a share. This is a coarse filter and it is meant
// to be: a bot that hides itself is a smaller problem than a bot that announces
// itself and gets counted anyway.
const BOT = /bot|crawl|spider|slurp|curl|wget|python-requests|headless|preview|scrape|monitor|uptime|facebookexternalhit|discordbot|whatsapp|telegram/i

export function looksAutomated(userAgent: string | undefined): boolean {
  if (!userAgent || userAgent.length < 8) return true
  return BOT.test(userAgent)
}

// A browser fetching a page it merely expects the reader might open has not
// shown it to anyone.
export function isPrefetch(event: H3Event): boolean {
  const purpose = getHeader(event, 'sec-purpose') || getHeader(event, 'purpose') || ''
  return /prefetch|prerender/i.test(purpose)
}

// Keyed with the day, so the same visitor is not linkable across days, and
// keyed with a secret, so the value cannot be produced from an address alone.
export function visitorKey(event: H3Event, day: string): string {
  const secret = process.env.BETTER_AUTH_SECRET || 'spectra-attribution'
  const agent = getHeader(event, 'user-agent') ?? ''
  return createHmac('sha256', `${secret}:${day}`)
    .update(`${clientIp(event)}|${agent}`)
    .digest('base64url')
    .slice(0, 22)
}

export async function recordView(event: H3Event, projectId: string): Promise<boolean> {
  if (isPrefetch(event) || looksAutomated(getHeader(event, 'user-agent'))) return false

  const day = metricDay()

  // Nothing is counted unless this insert actually created a row, which is what
  // makes a refresh free rather than another view.
  const first = await exec(
    `INSERT INTO project_view_seen (project_id, day, visitor) VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING`,
    [projectId, day, visitorKey(event, day)],
  )
  if (!first) return false

  await exec(
    `INSERT INTO project_metric (project_id, day, views) VALUES ($1, $2, 1)
     ON CONFLICT (project_id, day) DO UPDATE SET views = project_metric.views + 1`,
    [projectId, day],
  )
  return true
}

/** A join counts where a download does: the total and the daily chart are the same numbers. */
export async function recordPlay(event: H3Event, projectId: string): Promise<boolean> {
  const day = metricDay()
  const first = await exec(
    `INSERT INTO project_view_seen (project_id, day, visitor) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [projectId, day, `play:${visitorKey(event, day)}`])
  if (!first) return false
  await exec('UPDATE project SET downloads = downloads + 1 WHERE id = $1', [projectId])
  await recordDownload(projectId)
  return true
}

// A download redirect is a traffic metric. Settlement requires a separate event
// whose qualification and deduplication can be audited.
export async function recordDownload(projectId: string) {
  await exec(
    `INSERT INTO project_metric (project_id, day, downloads) VALUES ($1, $2, 1)
     ON CONFLICT (project_id, day) DO UPDATE SET downloads = project_metric.downloads + 1`,
    [projectId, metricDay()],
  )
}

const SEEN_RETENTION_DAYS = 3

export async function pruneViewSeen(): Promise<number> {
  return await exec('DELETE FROM project_view_seen WHERE day < $1',
    [metricDay(Date.now() - SEEN_RETENTION_DAYS * 86_400_000)])
}

export async function metricsForProject(projectId: string, days: number) {
  const from = metricDay(Date.now() - days * 86_400_000)
  return await q<{ day: string, views: number, downloads: number }>(
    `SELECT day, views, downloads FROM project_metric
     WHERE project_id = $1 AND day >= $2 ORDER BY day`,
    [projectId, from],
  )
}

export async function totalsForProject(projectId: string) {
  return await one<{ views: number, downloads: number }>(
    `SELECT COALESCE(SUM(views), 0)::int AS views,
            COALESCE(SUM(downloads), 0)::int AS downloads
     FROM project_metric WHERE project_id = $1`,
    [projectId],
  )
}
