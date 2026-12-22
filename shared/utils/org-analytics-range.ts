export const ANALYTICS_PERIODS = ['today', 'yesterday', '7', '14', '30', '90', 'year', 'all', 'custom'] as const
export type AnalyticsPeriod = typeof ANALYTICS_PERIODS[number]
export type AnalyticsBucket = 'day' | 'week' | 'month'

const DAY = 86_400_000
const dayStamp = (value: string) => Date.parse(`${value}T00:00:00Z`)
export const analyticsDay = (stamp: number) => new Date(stamp).toISOString().slice(0, 10)

function validDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(dayStamp(value)) && analyticsDay(dayStamp(value)) === value
}

export function organizationAnalyticsRange(period: unknown, from: unknown, to: unknown, first: number, now = Date.now()) {
  const today = analyticsDay(now)
  const startOfToday = dayStamp(today)
  let end = today
  let start: string
  switch (period) {
    case 'today': start = today; break
    case 'yesterday': start = end = analyticsDay(startOfToday - DAY); break
    case '7': case '14': case '30': case '90': case 'year':
      start = analyticsDay(startOfToday - ((period === 'year' ? 365 : Number(period)) - 1) * DAY)
      break
    case 'all': start = analyticsDay(Math.min(first, startOfToday)); break
    case 'custom':
      if (!validDay(from) || !validDay(to) || from > to || to > today || from < '1970-01-01') return null
      start = from; end = to; break
    default: return null
  }
  const days = (dayStamp(end) - dayStamp(start)) / DAY + 1
  const bucket: AnalyticsBucket = days <= 120 ? 'day' : days <= 540 ? 'week' : 'month'
  return { start, end, days, bucket }
}

export function analyticsBuckets(start: string, end: string, bucket: AnalyticsBucket): string[] {
  const cursor = new Date(dayStamp(start))
  if (bucket === 'month') cursor.setUTCDate(1)
  if (bucket === 'week') cursor.setUTCDate(cursor.getUTCDate() - ((cursor.getUTCDay() + 6) % 7))
  const dates: string[] = []
  while (cursor.getTime() <= dayStamp(end)) {
    dates.push(analyticsDay(cursor.getTime()))
    if (bucket === 'month') cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    else cursor.setUTCDate(cursor.getUTCDate() + (bucket === 'week' ? 7 : 1))
  }
  return dates
}
