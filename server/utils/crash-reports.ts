import { createHash } from 'node:crypto'

import { exec } from './db'

/** For the game's report and for the launcher's log, each. */
export const MAX_REPORT_BYTES = 256 * 1024

const RETENTION_DAYS = 90
// Anyone may post without an account, so the table has a ceiling of its own.
const MAX_REPORTS = 5000

export function isCrashReport(text: string): boolean {
  return /^---- Minecraft .{0,40}Report ----/m.test(text.slice(0, 2000))
}

/** What crashed, and a key that is the same for every report of the same crash. */
export function crashSummary(report: string): { title: string, signature: string } {
  const lines = report.split(/\r?\n/)
  const described = lines.findIndex(line => line.startsWith('Description: '))
  const start = lines.findIndex((line, i) => i > described && /^[\w$]+(\.[\w$]+)+(:|$)/.test(line))
  const title = (start >= 0 ? lines[start]! : lines[described]?.slice('Description: '.length) ?? '').trim() || 'Unknown crash'

  // Only the exception's class and where it was thrown: its message and the line
  // numbers differ between players who hit the same bug.
  const thrown = start >= 0 ? title.split(':')[0]! : title
  const frames = start >= 0
    ? lines.slice(start + 1).filter(line => /^\s+at /.test(line)).slice(0, 3)
        .map(line => line.trim().replace(/\(.*$/, '').replace(/^at .*\//, 'at '))
    : []

  return {
    title: title.slice(0, 300),
    signature: createHash('sha256').update([thrown, ...frames].join('\n')).digest('hex').slice(0, 16),
  }
}

export function pruneCrashReports() {
  return exec(
    `DELETE FROM crash_reports WHERE created < $1
     OR id IN (SELECT id FROM crash_reports ORDER BY created DESC OFFSET $2)`,
    [Date.now() - RETENTION_DAYS * 86_400_000, MAX_REPORTS],
  )
}
