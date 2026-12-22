export const MODGRADE_MALWARE = 'modgrade_malware'

const FEED_URL = 'https://modgrade.com/api/v1/malware.json'
const REFRESH_MS = 2 * 60 * 60_000
const RETRY_MS = 5 * 60_000
const SHA1 = /^[a-f0-9]{40}$/i

export type ModgradeIndex = ReadonlyMap<string, string>

let index: ModgradeIndex | undefined
let etag: string | null = null
let refreshAfter = 0
let refreshing: Promise<ModgradeIndex | undefined> | undefined

function parseFeed(payload: unknown): ModgradeIndex {
  const feed = payload as { version?: unknown, count?: unknown, projects?: unknown } | null
  if (feed?.version !== 1 || !Array.isArray(feed.projects) || feed.count !== feed.projects.length) {
    throw new Error('unexpected malware feed format')
  }

  const entries = new Map<string, string>()
  for (const project of feed.projects) {
    if (project?.confirmed !== true) continue
    if (typeof project.url !== 'string' || !project.url.startsWith('https://modgrade.com/') || !Array.isArray(project.affected_files)) {
      throw new Error('invalid confirmed project in malware feed')
    }
    for (const file of project.affected_files) {
      if (typeof file?.sha1 !== 'string' || !SHA1.test(file.sha1)) {
        throw new Error('invalid SHA-1 in malware feed')
      }
      entries.set(file.sha1.toLowerCase(), project.url)
    }
  }
  return entries
}

async function refreshFeed(): Promise<ModgradeIndex | undefined> {
  try {
    const headers = new Headers({ accept: 'application/json', 'user-agent': 'Spectra (https://usespectra.app)' })
    if (etag) headers.set('if-none-match', etag)

    const response = await fetch(FEED_URL, { headers, redirect: 'error', signal: AbortSignal.timeout(5_000) })
    if (response.status !== 304 || !etag) {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      index = parseFeed(await response.json())
      etag = response.headers.get('etag')
    }
    refreshAfter = Date.now() + REFRESH_MS
  }
  catch (error) {
    // Keep confirmed detections available through a failed refresh. With no
    // snapshot yet, uploads still go through Spectra's own scanner.
    refreshAfter = Date.now() + RETRY_MS
    console.warn('[modgrade] malware feed refresh failed', error)
  }
  return index
}

/** One cache and refresh per worker. No upload details enter the HTTP request. */
export async function modgradeIndex(): Promise<ModgradeIndex | undefined> {
  if (Date.now() < refreshAfter) return index
  refreshing ??= refreshFeed().finally(() => { refreshing = undefined })
  return refreshing
}

export async function refuseModgradeMalware(files: ReadonlyArray<{ sha1: string }>, dependencies: ReadonlyArray<{ hashes: { sha1: string } }> = []) {
  if (!files.length && !dependencies.length) return
  const known = await modgradeIndex()
  if (known && (files.some(file => known.has(file.sha1)) || dependencies.some(file => known.has(file.hashes.sha1)))) {
    throw createError({ statusCode: 422, statusMessage: 'Publication blocked by the malware scanner' })
  }
}
