import { describe, expect, it } from 'vitest'
import { analyticsBuckets, organizationAnalyticsRange } from '../../shared/utils/org-analytics-range'
import { compatibilityRanges } from '../../shared/utils/game-version-groups'

describe('organization analytics date ranges', () => {
  const first = Date.parse('2024-01-19T13:00:00Z')
  const now = Date.parse('2026-12-21T19:00:00Z')

  it('uses inclusive UTC calendar dates', () => {
    expect(organizationAnalyticsRange('yesterday', '', '', first, now)).toEqual({ start: '2026-12-20', end: '2026-12-20', days: 1, bucket: 'day' })
    expect(organizationAnalyticsRange('7', '', '', first, now)).toEqual({ start: '2026-12-15', end: '2026-12-21', days: 7, bucket: 'day' })
    expect(organizationAnalyticsRange('all', '', '', first, now)).toMatchObject({ start: '2024-01-19', end: '2026-12-21', bucket: 'month' })
  })

  it('rejects invalid dates and aligns weekly buckets to Mondays', () => {
    expect(organizationAnalyticsRange('custom', '2026-02-29', '2026-03-01', first, now)).toBeNull()
    expect(organizationAnalyticsRange('custom', '2026-12-21', '2026-12-22', first, now)).toBeNull()
    expect(analyticsBuckets('2026-12-16', '2026-12-21', 'week')).toEqual(['2026-12-14', '2026-12-21'])
  })
})

it('compacts contiguous Minecraft releases without implying support for gaps', () => {
  expect(compatibilityRanges(['1.21.1', '1.21.2', '1.21.4', '1.21.3-pre1', '1.21.5']))
    .toEqual(['1.21.4-1.21.5', '1.21.1-1.21.2', '1.21.3-pre1'])
})
