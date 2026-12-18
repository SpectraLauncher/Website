import { PROJECT_CATALOG_TYPES } from '~~/shared/utils/catalog-types'

export const QUEUE_STATUSES = ['pending', 'rejected', 'draft'] as const
export const QUEUE_ASSIGNMENTS = ['anyone', 'me', 'nobody', 'others'] as const

export interface QueueFilters {
  q: string
  type: string
  status: typeof QUEUE_STATUSES[number]
  assigned: typeof QUEUE_ASSIGNMENTS[number]
}

const first = (value: unknown) => Array.isArray(value) ? value[0] : value
const pick = <T extends string>(list: readonly T[], value: unknown): T =>
  list.find(item => item === first(value)) ?? list[0]!

export function queueFilters(query: Record<string, unknown>): QueueFilters {
  const q = first(query.q)
  const type = first(query.type)
  return {
    q: typeof q === 'string' ? q.slice(0, 200) : '',
    type: PROJECT_CATALOG_TYPES.find(id => id === type) ?? 'all',
    status: pick(QUEUE_STATUSES, query.status),
    assigned: pick(QUEUE_ASSIGNMENTS, query.assigned),
  }
}

export function queueQuery(filters: QueueFilters): Record<string, string> {
  const query: Record<string, string> = {}
  if (filters.q.trim()) query.q = filters.q.trim()
  if (filters.type !== 'all') query.type = filters.type
  if (filters.status !== 'pending') query.status = filters.status
  if (filters.assigned !== 'anyone') query.assigned = filters.assigned
  return query
}

export function queueRequest(filters: QueueFilters) {
  return {
    status: filters.status,
    q: filters.q.trim() || undefined,
    type: filters.type === 'all' ? undefined : filters.type,
    assigned: filters.assigned === 'anyone' ? undefined : filters.assigned,
  }
}

export function reviewBackLink(query: Record<string, unknown>) {
  if (first(query.from) === 'inbox') {
    const filter = first(query.filter)
    return { path: '/admin', query: { tab: 'queue', ...(typeof filter === 'string' ? { filter } : {}) } }
  }
  return { path: '/admin/catalog', query: queueQuery(queueFilters(query)) }
}

export const useReviewNotes = () => useState<Record<string, string>>('review-notes', () => ({}))
