import { expect, test } from 'vitest'
import type { PlaceReport, ReportCategory } from '../reports/reports.ts'
import type { MeasuredRoute } from './lamps.ts'
import { reportWeight, scoreRouteReports } from './routeReports.ts'

const now = new Date('2026-12-02T22:00:00Z')
const route: MeasuredRoute = {
  coordinates: [
    [5.46, 51.44],
    [5.48, 51.44],
  ],
  duration: 600,
  length: 1400,
  lampCount: 20,
  brokenCount: 0,
  lampsPerKm: 20,
  longestDark: 80,
  darkStretches: [],
}
function report(category: ReportCategory, hours = 1, id: string = category): PlaceReport {
  return {
    id,
    category,
    coordinates: [5.47, 51.44],
    reportedAt: new Date(+now - hours * 3_600_000),
  }
}

test('fresh reports follow the category weights without counting a broken light twice', () => {
  expect(
    ['unsafe', 'dark_area', 'other', 'quiet', 'broken_light'].map((category) =>
      reportWeight(report(category as ReportCategory), now),
    ),
  ).toEqual([10, 3, 2, 1, 0])
})

test('a report stays at full weight for three hours and fades to zero at expiry', () => {
  expect(reportWeight(report('unsafe', 3), now)).toBe(10)
  expect(reportWeight(report('unsafe', 13.5), now)).toBe(5)
  expect(reportWeight(report('unsafe', 24), now)).toBe(0)
  expect(reportWeight(report('unsafe', 25), now)).toBe(0)
  expect(reportWeight(report('dark_area', 30 * 24), now)).toBe(0)
  expect(reportWeight(report('other', 7 * 24), now)).toBe(0)
  expect(reportWeight(report('quiet', 7 * 24), now)).toBe(0)
})

test('only the three strongest reports per category count, regardless of input order', () => {
  const reports = [
    report('unsafe', 20, 'old'),
    ...[1, 2, 3, 4].map((n) => report('unsafe', 1, String(n))),
    report('dark_area'),
  ]
  expect(scoreRouteReports([route], reports, now)[0].points).toBe(33)
  expect(scoreRouteReports([route], reports.reverse(), now)[0].points).toBe(33)
})

test('a report within 100 metres counts equally while a neighbouring distant spot does not', () => {
  const near = { ...report('unsafe'), coordinates: [5.47, 51.4408] as [number, number] }
  const far = { ...report('unsafe'), coordinates: [5.47, 51.4411] as [number, number] }
  expect(scoreRouteReports([route], [near], now)[0].points).toBe(10)
  expect(scoreRouteReports([route], [far], now)[0].points).toBe(0)
})

test('expired, invalid, future and duplicate reports do not inflate the score', () => {
  const reports = [
    report('unsafe'),
    report('unsafe'),
    report('unsafe', 24, 'expired'),
    report('unsafe', -1, 'future'),
    { ...report('unsafe', 1, 'invalid'), reportedAt: new Date('invalid') },
  ]
  const [result] = scoreRouteReports([route], reports, now)
  expect(result.points).toBe(10)
  expect(result.recentCount).toBe(1)
  expect(scoreRouteReports([{ ...route, coordinates: [] }], reports, now)[0].points).toBe(0)
})
