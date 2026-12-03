import type { BrokenLight } from './brokenLights.ts'
import type { ReportCategory, PlaceReport } from '../reports/reports.ts'
import { measureFromLine, metresFrom } from './geometry.ts'
import { lampReach, type MeasuredRoute } from './lamps.ts'

export type RouteReports = {
  quietLabel?: 'Quiet' | 'More quiet'
  quietCount: number
  darkCount: number
  unsafeCount: number
  otherCount: number
  brokenCount: number
}

// Assumption: 100 m includes the uncertainty of reports rounded to about 110 × 70 m.
export const routeReportReach = 100

export function reportsAlongRoutes(
  routes: MeasuredRoute[],
  reports: PlaceReport[],
  brokenLights: BrokenLight[] = [],
): RouteReports[] {
  const counts = routes.map((route) => {
    const result: RouteReports = {
      quietCount: 0,
      darkCount: 0,
      unsafeCount: 0,
      otherCount: 0,
      brokenCount: route.brokenCount,
    }
    const origin = route.coordinates[0]
    if (!origin || route.coordinates.length < 2) return result
    const project = metresFrom(origin)
    const line = route.coordinates.map(project)
    const nearbyBroken = brokenLights.filter(
      (light) => measureFromLine(line, project(light.coordinates)).distance <= lampReach,
    ).length
    // An exact lamp belongs to the route only within the same corridor used for lamp ranking.
    result.brokenCount = Math.max(result.brokenCount, nearbyBroken)
    for (const report of reports) {
      if (measureFromLine(line, project(report.coordinates)).distance > routeReportReach) continue
      if (report.category === 'quiet') result.quietCount++
      else if (report.category === 'dark_area') result.darkCount++
      else if (report.category === 'unsafe') result.unsafeCount++
      else if (report.category === 'other') result.otherCount++
      else if (report.category === 'broken_light') result.brokenCount++
    }
    return result
  })
  const densities = counts.map(
    (count, index) => count.quietCount / Math.max(0.001, routes[index].length / 1000),
  )
  const positive = densities.filter((value) => value > 0)
  const highest = Math.max(0, ...positive)
  const hasComparison = positive.some((value) => value < highest)
  return counts.map((count, index) => ({
    ...count,
    quietLabel:
      count.quietCount === 0
        ? undefined
        : hasComparison && densities[index] === highest
          ? 'More quiet'
          : 'Quiet',
  }))
}

export type RouteReportScore = {
  points: number
  recentCount: number
  recentUnsafeCount: number
  reports: PlaceReport[]
}

// Assumption: research proposal values, to validate with users. See docs/map.md.
const categoryPoints: Record<ReportCategory, number> = {
  unsafe: 10,
  dark_area: 3,
  other: 2,
  quiet: 1,
  broken_light: 0,
}
const lifetimeHours: Record<ReportCategory, number> = {
  unsafe: 24,
  dark_area: 30 * 24,
  other: 7 * 24,
  quiet: 7 * 24,
  broken_light: 14 * 24,
}
export const fullWeightHours = 3
const reportsPerCategory = 3

export function reportWeight(report: PlaceReport, now: Date): number {
  const age = (now.getTime() - report.reportedAt.getTime()) / 3_600_000
  const lifetime = lifetimeHours[report.category]
  if (!Number.isFinite(age) || age < 0 || age >= lifetime) return 0
  const fade = age <= fullWeightHours ? 1 : (lifetime - age) / (lifetime - fullWeightHours)
  return categoryPoints[report.category] * fade
}

/** Only already-loaded, rounded report spots are used; no extra location requests. */
export function scoreRouteReports(
  routes: MeasuredRoute[],
  reports: PlaceReport[],
  now = new Date(),
): RouteReportScore[] {
  return routes.map((route) => {
    const result: RouteReportScore = {
      points: 0,
      recentCount: 0,
      recentUnsafeCount: 0,
      reports: [],
    }
    if (route.coordinates.length < 2) return result
    const project = metresFrom(route.coordinates[0])
    const line = route.coordinates.map(project)
    const nearby = [...new Map(reports.map((report) => [report.id, report])).values()].filter(
      (report) =>
        reportWeight(report, now) > 0 &&
        measureFromLine(line, project(report.coordinates)).distance <= routeReportReach,
    )
    for (const category of Object.keys(categoryPoints) as ReportCategory[]) {
      const strongest = nearby
        .filter((report) => report.category === category)
        .sort((a, b) => reportWeight(b, now) - reportWeight(a, now))
        .slice(0, reportsPerCategory)
      result.points += strongest.reduce((sum, report) => sum + reportWeight(report, now), 0)
    }
    result.reports = nearby
    const recent = nearby.filter(
      (report) => now.getTime() - report.reportedAt.getTime() <= fullWeightHours * 3_600_000,
    )
    result.recentCount = recent.length
    result.recentUnsafeCount = recent.filter((report) => report.category === 'unsafe').length
    return result
  })
}
