
import {
  placeOf,
  rectanglesAlong,
} from '../../../src/features/map/geometry.ts'

import {
  lampReach,
  lampsInUrl,
  measureRoute,
} from '../../../src/features/map/lamps.ts'

import {
  fetchJson,
} from '../../../src/features/map/fetchJson.ts'

import {
  reportPenalty,
  combineSafetyScore,
  type ReportRow,
} from './routeSafety.ts'

import type { PlannedRoute } from './planRoute.ts'

// get active reports from supabase
export async function fetchActiveReports(
  url: string,
  apiKey: string,
  authorization: string,
  now: Date,
  signal: AbortSignal,
): Promise<ReportRow[]> {
  const reports: ReportRow[] = []
  const pageSize = 500

  let after: string | undefined

  while (true) {
    // only get the information needed for the score
    const params = new URLSearchParams({
      select: 'id,category,lat,lng,lamp_id,created_at,expires_at',
      expires_at: `gt.${now.toISOString()}`,
      order: 'id.asc',
      limit: String(pageSize),
    })

    if (after) {
      params.set('id', `gt.${after}`)
    }

    const response = await fetch(
      `${url}/rest/v1/reports?${params}`,
      {
        headers: {
          apikey: apiKey,
          Authorization: authorization,
        },
        signal,
      },
    )

    if (!response.ok) {
      throw new Error('Could not read active reports')
    }

    const page = (await response.json()) as ReportRow[]

    if (!Array.isArray(page)) {
      throw new Error('Invalid reports response')
    }

    if (page.length === 0) return reports

    reports.push(...page)

    // get the next page so we dont miss any reports
    const next = page[page.length - 1].id

    if (!next || next === after) {
      throw new Error('Invalid report pagination')
    }

    after = next
  }
}

// get the locations of broken lights
function getBrokenPlaces(
  reports: ReportRow[],
): Set<string> {
  const places = reports
    .filter((report) =>
      report.lamp_id !== null &&
      Number.isFinite(report.lng) &&
      Number.isFinite(report.lat)
    )
    .map((report) =>
      placeOf([report.lng, report.lat]),
    )

  return new Set(places)
}

// get the streetlights near the route
async function fetchRouteLamps(
  route: PlannedRoute,
  signal: AbortSignal,
): Promise<unknown> {
  const url = lampsInUrl(
    rectanglesAlong(
      route.coordinates,
      lampReach + 5,
    ),
    'geo_point_2d,schakelschema_lamp',
  )

  const answer = await fetchJson(url, signal)

  if (!Array.isArray(
    (answer as { features?: unknown } | null)?.features
  )) {
    throw new Error('Invalid streetlight data')
  }

  return answer
}

export type ScoredRoute = PlannedRoute & {
  safetyScore: number | null
}

// combine the lighting score with recent reports
export async function scorePlannedRoutes(
  routes: PlannedRoute[],
  url: string,
  apiKey: string,
  authorization: string,
): Promise<ScoredRoute[]> {
  if (routes.length === 0) return []

  const now = new Date()
  const signal = AbortSignal.timeout(12_000)

  let reports: ReportRow[]

  try {
    reports = await fetchActiveReports(
      url,
      apiKey,
      authorization,
      now,
      signal,
    )
  } catch {
    // dont give a score if the reports could not be loaded
    return routes.map((route) => ({
      ...route,
      safetyScore: null,
    }))
  }

  const brokenPlaces = getBrokenPlaces(reports)

  return Promise.all(
    routes.map(async (route) => {
      try {
        const lamps = await fetchRouteLamps(
          route,
          signal,
        )

        // reuse the existing lighting calculation
        const lighting = measureRoute(
          route,
          lamps,
          brokenPlaces,
        )

        const penalty = reportPenalty(
          route.coordinates,
          reports,
          now,
        )

        const safetyScore = combineSafetyScore(
          lighting.lampsPerKm,
          penalty,
        )

        return {
          ...route,
          safetyScore,
        }
      } catch {
        // keep the route available if the score fails
        return {
          ...route,
          safetyScore: null,
        }
      }
    }),
  )
}
