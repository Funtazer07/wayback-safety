import RouteChoiceReason from './RouteChoiceReason.tsx'
import type { RouteRecommendation } from './routeChoice.ts'
import { formatDistance, formatMinutes } from './formatRoute.ts'
import type { MeasuredRoute } from './lamps.ts'
import RouteBadges from './RouteBadges.tsx'
import RouteDescription from './RouteDescription.tsx'
import type { RouteReports } from './routeReports.ts'
import { fastestIndex, mostLightsIndex } from './routeChoice.ts'

type RouteSummaryProps = {
  routes: MeasuredRoute[]
  selectedIndex: number
  reports?: RouteReports[]
  recommendation?: RouteRecommendation
  now?: Date
  onShowAll: () => void
}

function RouteSummary({
  routes,
  selectedIndex,
  onShowAll,
  reports = [],
  recommendation,
  now,
}: RouteSummaryProps) {
  const route = routes[selectedIndex]

  return (
    <section className="map-sheet route-summary" aria-label="Your route">
      <p className="route-summary-text">
        <RouteBadges
          isMostLights={selectedIndex === mostLightsIndex(routes)}
          isFastest={selectedIndex === fastestIndex(routes)}
        />
        <span className="route-time">{formatMinutes(route.duration)}</span>
        <span className="route-distance">{formatDistance(route.length)}</span>
        <RouteDescription
          isMostLights={selectedIndex === mostLightsIndex(routes)}
          isFastest={selectedIndex === fastestIndex(routes)}
          brokenCount={route.brokenCount}
          darkStretchCount={route.darkStretches.length}
          reports={reports[selectedIndex]}
        >
          <RouteChoiceReason index={selectedIndex} recommendation={recommendation} now={now} />
        </RouteDescription>
      </p>
      <button type="button" onClick={onShowAll}>
        Other routes
      </button>
    </section>
  )
}

export default RouteSummary
