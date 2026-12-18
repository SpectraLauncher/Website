export interface ReviewReport {
  id: string
  created: number
  reason: string
  itemType: string
  body: string
  target: { path: string, label: string } | null
  reporter: { username: string | null, name: string | null } | null
  sla: { late: boolean, soon: boolean }
  claim: { url: string, code: string, found: boolean | null, checkedAt: number | null } | null
}

export interface ReviewApplication {
  id: string
  created: number
  kind: 'partner' | 'organization'
  body: string
  links: Record<string, string>
  subject: { slug: string | null, name: string | null, image: string | null }
}

export interface ReviewProject {
  id: string
  created: number
  title: string
  type: string
  flagged: number
  reviewer: { username: string | null } | null
}

export interface ReviewVersion {
  id: string
  created: number
  number: string
  project: { id: string, title: string }
}

export interface ReviewSources {
  reports: ReviewReport[]
  verification: ReviewApplication[]
  projects: ReviewProject[]
  versions: ReviewVersion[]
}

export type ReviewRow = {
  [K in keyof ReviewSources]: { kind: K, item: ReviewSources[K][number] }
}[keyof ReviewSources]

export const REVIEW_FILTERS = ['everything', 'reports', 'projects', 'verification'] as const
export type ReviewFilter = typeof REVIEW_FILTERS[number]

export function reviewFilter(value: unknown): ReviewFilter {
  return REVIEW_FILTERS.find(id => id === value) ?? 'everything'
}

function priority(row: ReviewRow) {
  if (row.kind !== 'reports') return 2
  return row.item.sla.late ? 0 : row.item.sla.soon ? 1 : 2
}

// Versions awaiting a permissions review are handled in their project's editor.
export function reviewRows(sources: ReviewSources, filter: ReviewFilter) {
  const rows: ReviewRow[] = []
  if (filter === 'everything' || filter === 'projects') {
    for (const item of sources.projects) rows.push({ kind: 'projects', item })
    for (const item of sources.versions) rows.push({ kind: 'versions', item })
  }
  if (filter === 'everything' || filter === 'reports') {
    for (const item of sources.reports) rows.push({ kind: 'reports', item })
  }
  if (filter === 'everything' || filter === 'verification') {
    for (const item of sources.verification) rows.push({ kind: 'verification', item })
  }
  return rows.sort((a, b) => priority(a) - priority(b) || a.item.created - b.item.created)
}
