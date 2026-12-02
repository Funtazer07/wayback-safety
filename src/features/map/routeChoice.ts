import type { PlaceReport } from '../reports/reports.ts'
import { reportWeight, scoreRouteReports, type RouteReportScore } from './routeReports.ts'
import type { MeasuredRoute } from './lamps.ts'

export function fastestIndex(routes: MeasuredRoute[]): number {
  return routes.reduce(
    (best, route, index) => (route.duration < routes[best].duration ? index : best),
    0,
  )
}

/** Most lights per km; on a tie, the shortest dark piece. */
export function mostLightsIndex(routes: MeasuredRoute[]): number {
  return routes.reduce((best, route, index) => {
    const bestRoute = routes[best]
    if (route.lampsPerKm > bestRoute.lampsPerKm) return index
    if (route.lampsPerKm === bestRoute.lampsPerKm && route.longestDark < bestRoute.longestDark) {
      return index
    }
    return best
  }, 0)
}

export function mostLightsFirst(routes: MeasuredRoute[]): MeasuredRoute[] {
  if (routes.length === 0) return routes
  const recommended = routes[mostLightsIndex(routes)]
  return [recommended, ...routes.filter((route) => route !== recommended)]
}

export type RouteRecommendation = {
  index: number
  scores: RouteReportScore[]
  avoidedReport?: PlaceReport
  extraSeconds: number
}

/** Assumption: both detour limits and the three-point margin come from the research proposal. */
export function recommendRoute(
  routes: MeasuredRoute[],
  reports: PlaceReport[],
  now = new Date(),
): RouteRecommendation {
  const scores = scoreRouteReports(routes, reports, now)
  if (routes.length === 0) return { index: -1, scores, extraSeconds: 0 }
  const fastest = routes[fastestIndex(routes)].duration
  const limit = fastest + Math.min(fastest * 0.25, 300)
  let eligible = routes.map((_, index) => index).filter((index) => routes[index].duration <= limit)
  // A fresh unsafe-situation report must not win when an eligible alternative avoids it.
  const withoutUnsafe = eligible.filter((index) => scores[index].recentUnsafeCount === 0)
  if (withoutUnsafe.length > 0) eligible = withoutUnsafe
  const lowest = Math.min(...eligible.map((index) => scores[index].points))
  const contenders = eligible.filter((index) => scores[index].points - lowest < 3)
  const index = contenders[mostLightsIndex(contenders.map((index) => routes[index]))]
  const avoidedReport = scores
    .filter(
      (score, other) =>
        other !== index &&
        routes[other].duration <= limit &&
        (score.points - scores[index].points >= 3 ||
          (score.recentUnsafeCount > 0 && scores[index].recentUnsafeCount === 0)),
    )
    .flatMap((score) => score.reports)
    .filter((report) => !scores[index].reports.some((onRoute) => onRoute.id === report.id))
    .sort(
      (a, b) =>
        Number(b.category === 'unsafe') - Number(a.category === 'unsafe') ||
        reportWeight(b, now) - reportWeight(a, now) ||
        b.reportedAt.getTime() - a.reportedAt.getTime(),
    )[0]
  return { index, scores, avoidedReport, extraSeconds: routes[index].duration - fastest }
}
