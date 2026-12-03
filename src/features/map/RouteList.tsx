
import RouteChoiceReason from './RouteChoiceReason.tsx'
import type { RouteRecommendation } from './routeChoice.ts'
import { formatDistance, formatMinutes } from './formatRoute.ts'
import type { MeasuredRoute } from './lamps.ts'
import RouteBadges from './RouteBadges.tsx'
import RouteDescription from './RouteDescription.tsx'
import type { RouteReports } from './routeReports.ts'
import { fastestIndex, mostLightsIndex } from './routeChoice.ts'

// added for scrum-160
import type { PlaceReport } from '../reports/reports.ts'
import {
  reportPenalty,
  combineSafetyScore,
  lifetimeHours,
  type ReportRow,
} from '../../../supabase/functions/plan-route/routeSafety.ts'

type RouteListProps = {
  routes: MeasuredRoute[]
  selectedIndex: number
  reports?: RouteReports[]
  recommendation?: RouteRecommendation
  now?: Date
  onSelect: (index: number) => void
  placeReports?: PlaceReport[]
}

function brokenText(count: number): string {
  return count === 1
    ? '1 light on this route is reported broken'
    : `${count} lights on this route are reported broken`
}

// use the existing reports for the local preview
function previewReportRows(reports: PlaceReport[]): ReportRow[] {
  return reports
    .filter((report) =>
      Number.isFinite(report.reportedAt.getTime()) &&
      Object.hasOwn(lifetimeHours, report.category)
    )
    .map((report) => ({
      id: report.id,
      category: report.category,
      lat: report.coordinates[1],
      lng: report.coordinates[0],
      lamp_id: null,
      created_at: report.reportedAt.toISOString(),
      expires_at: new Date(
        report.reportedAt.getTime() +
          lifetimeHours[report.category] * 3_600_000,
      ).toISOString(),
    }))
}

function RouteList({
  routes,
  selectedIndex,
  onSelect,
  reports = [],
  placeReports = [],
  recommendation,
  now,
}: RouteListProps) {
  const fastest = fastestIndex(routes)
  const mostLights = mostLightsIndex(routes)

  // preview the score until the backend is updated
  const previewNow = now ?? new Date()
  const previewReports = import.meta.env.DEV
    ? previewReportRows(placeReports)
    : []

  return (
    <section
      className="map-sheet route-sheet"
      aria-labelledby="routes-title"
      aria-describedby="route-register-note"
    >
      <h2 id="routes-title">Choose a route</h2>
      <div className="route-list">
        {routes.map((route, index) => (
          <button
            // The whole list is replaced after each plan.
            key={index}
            type="button"
            className="route-card"
            aria-pressed={index === selectedIndex}
            onClick={() => onSelect(index)}
          >
            <span className="route-line">
              <span className="route-top">
                <span className="route-time">{formatMinutes(route.duration)}</span>
                <span className="route-muted">{formatDistance(route.length)}</span>
              </span>
              <RouteBadges isMostLights={index === mostLights} isFastest={index === fastest} />
            </span>
            <RouteDescription
              isMostLights={index === mostLights}
              isFastest={index === fastest}
              brokenCount={route.brokenCount}
              darkStretchCount={route.darkStretches.length}
              reports={reports[index]}
            >
              <RouteChoiceReason index={index} recommendation={recommendation} now={now} />
            </RouteDescription>
            <span className="route-line route-measurements">
              <span className="route-lights">
                {route.lampCount} lights, {Math.round(route.lampsPerKm)} per km
              </span>
              {index === selectedIndex && <span className="route-shown">On the map</span>}
            </span>
            <span className="route-muted route-gap">
              Longest gap between lights: {formatDistance(route.longestDark)}
            </span>
            {route.brokenCount > 0 && (
              <span className="route-broken">{brokenText(route.brokenCount)}</span>
            )}

            {/* temporary safety score preview for scrum-160 */}
            {import.meta.env.DEV && (
              <span
                style={{
                  gridColumn: '1 / -1',
                  gridRow: 4,
                  fontSize: '0.75rem',
                  paddingTop: '0.25rem',
                }}
              >
                {route.safetyScore !== undefined
                  ? `Safety score: ${
                      route.safetyScore === null
                        ? 'Unavailable'
                        : route.safetyScore.toFixed(1)
                    }`
                  : `Safety score (local preview): ${combineSafetyScore(
                      route.lampsPerKm,
                      reportPenalty(
                        route.coordinates,
                        previewReports,
                        previewNow,
                      ),
                    ).toFixed(1)}`}
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="route-register-note" id="route-register-note">
        Counted from the municipality's register of street lights: where lamps stand, not whether
        they are on. Lights reported as broken, and lights the municipality switches off at night,
        do not count. After dusk, dark stretches of the chosen route are marked with a moon on the
        map.
      </p>
    </section>
  )
}

export default RouteList
