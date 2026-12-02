
import {
  measureFromLine,
  metresFrom,
  type LngLat,
} from '../../../src/features/map/geometry.ts'

// using the same report weights from SCRUM-159 and SCRUM-161
const categoryPoints = {
  unsafe: 10,
  dark_area: 3,
  other: 2,
  quiet: 1,
  broken_light: 0,
}

// how long each report stays active in hours
export const lifetimeHours = {
  unsafe: 24,
  dark_area: 720,
  other: 168,
  quiet: 168,
  broken_light: 336,
}

export type ReportCategory = keyof typeof categoryPoints

export type ReportRow = {
  id: string
  category: ReportCategory
  lat: number
  lng: number
  lamp_id: string | null
  created_at: string
  expires_at: string
}

const fullWeightHours = 3

// only count reports within 100m of the route
const routeReportReach = 100

// limit how many reports count per category
const reportsPerCategory = 3

// check the age of the report and ignore expired reports
function activeAge(report: ReportRow, now: Date): number | null {
  const age =
    (now.getTime() - Date.parse(report.created_at)) / 3_600_000

  const expires = Date.parse(report.expires_at)

  if (!Object.hasOwn(lifetimeHours, report.category)) return null

  if (
    !Number.isFinite(age) ||
    age < 0 ||
    age >= lifetimeHours[report.category]
  ) {
    return null
  }

  if (!Number.isFinite(expires) || expires <= now.getTime()) {
    return null
  }

  return age
}

// calculate how much the report affects the score
export function reportWeight(
  report: ReportRow,
  now: Date,
): number {
  const age = activeAge(report, now)

  if (age === null) return 0

  const lifetime = lifetimeHours[report.category]

  // keep the full weight for 3 hours and slowly reduce it after
  const fade =
    age <= fullWeightHours
      ? 1
      : (lifetime - age) / (lifetime - fullWeightHours)

  return categoryPoints[report.category] * fade
}

// calculate the total penalty from reports near the route
export function reportPenalty(
  coordinates: LngLat[],
  reports: ReportRow[],
  now: Date,
): number {
  if (coordinates.length < 2) return 0

  const project = metresFrom(coordinates[0])
  const line = coordinates.map(project)

  const byCategory: Partial<Record<ReportCategory, number[]>> = {}
  const seen = new Set<string>()

  for (const report of reports) {
    // avoid counting the same report twice
    if (seen.has(report.id)) continue
    seen.add(report.id)

    const weight = reportWeight(report, now)

    if (
      weight <= 0 ||
      !Number.isFinite(report.lng) ||
      !Number.isFinite(report.lat)
    ) {
      continue
    }

    // ignore reports that are more than 100m away
    const distance = measureFromLine(
      line,
      project([report.lng, report.lat]),
    ).distance

    if (distance > routeReportReach) continue

    const weights = (byCategory[report.category] ??= [])
    weights.push(weight)
  }

  // only count the 3 highest penalties per category
  return Object.values(byCategory).reduce(
    (sum, weights) =>
      sum +
      weights
        .sort((a, b) => b - a)
        .slice(0, reportsPerCategory)
        .reduce((a, b) => a + b, 0),
    0,
  )
}

// subtract the report penalty from the lighting score for now
// might change this after discussing it with the team
export function combineSafetyScore(
  lampsPerKm: number,
  penalty: number,
): number {
  return lampsPerKm - penalty
}
