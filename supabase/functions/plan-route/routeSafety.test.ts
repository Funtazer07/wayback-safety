
import { expect, test } from 'vitest'
import {
  reportWeight,
  reportPenalty,
  combineSafetyScore,
  type ReportRow,
} from './routeSafety.ts'
import type { LngLat } from '../../../src/features/map/geometry.ts'

// use a fixed date so the test results stay the same
const now = new Date('2026-11-30T22:00:00Z')

// example route in eindhoven
const route: LngLat[] = [
  [5.47, 51.44],
  [5.47, 51.442],
]

// example report near the route
function createReport(
  changes: Partial<ReportRow> = {},
): ReportRow {
  return {
    id: 'report-1',
    category: 'unsafe',
    lat: 51.441,
    lng: 5.47,
    lamp_id: null,
    created_at: '2026-11-30T21:00:00Z',
    expires_at: '2026-12-01T21:00:00Z',
    ...changes,
  }
}

test('route without reports keeps its lighting score', () => {
  const penalty = reportPenalty(route, [], now)
  const score = combineSafetyScore(40, penalty)

  expect(score).toBe(40)
})

test('a recent harassment report lowers the safety score', () => {
  const report = createReport()
  const penalty = reportPenalty(route, [report], now)
  const score = combineSafetyScore(40, penalty)

  expect(penalty).toBe(10)
  expect(score).toBe(30)
})

test('expired reports do not affect the score', () => {
  const report = createReport({
    created_at: '2026-11-29T21:00:00Z',
    expires_at: '2026-11-30T21:00:00Z',
  })

  expect(reportPenalty(route, [report], now)).toBe(0)
})

test('reports outside 100m do not count', () => {
  const report = createReport({
    lng: 5.474,
  })

  expect(reportPenalty(route, [report], now)).toBe(0)
})

test('older reports have less impact on the score', () => {
  const recent = createReport()

  const older = createReport({
    created_at: '2026-11-30T10:00:00Z',
    expires_at: '2026-12-01T10:00:00Z',
  })

  expect(reportWeight(recent, now)).toBe(10)
  expect(reportWeight(older, now)).toBeCloseTo(5.71, 2)
})

test('only the three highest penalties per category count', () => {
  const reports = [
    createReport({ id: 'report-1' }),
    createReport({ id: 'report-2' }),
    createReport({ id: 'report-3' }),
    createReport({ id: 'report-4' }),
  ]

  expect(reportPenalty(route, reports, now)).toBe(30)
})

test('the same report is not counted twice', () => {
  const report = createReport()

  expect(
    reportPenalty(route, [report, report], now),
  ).toBe(10)
})

test('broken lights have no extra penalty', () => {
  const report = createReport({
    category: 'broken_light',
  })

  expect(reportPenalty(route, [report], now)).toBe(0)
})

test('reports from different categories are added together', () => {
  const reports = [
    createReport({
      id: 'report-1',
      category: 'unsafe',
    }),
    createReport({
      id: 'report-2',
      category: 'dark_area',
    }),
    createReport({
      id: 'report-3',
      category: 'other',
    }),
  ]

  expect(reportPenalty(route, reports, now)).toBe(15)
})
