import RouteChoiceReason from './RouteChoiceReason.tsx'
import type { RouteRecommendation } from './routeChoice.ts'
import { formatDistance, formatMinutes } from './formatRoute.ts'
import type { MeasuredRoute } from './lamps.ts'
import RouteBadges from './RouteBadges.tsx'
import RouteDescription from './RouteDescription.tsx'
import type { RouteReports } from './routeReports.ts'
import { fastestIndex, mostLightsIndex } from './routeChoice.ts'

type RouteListProps = {
  routes: MeasuredRoute[]
  selectedIndex: number
  reports?: RouteReports[]
  recommendation?: RouteRecommendation
  now?: Date
  onSelect: (index: number) => void
}

function brokenText(count: number): string {
  return count === 1
    ? '1 light on this route is reported broken'
    : `${count} lights on this route are reported broken`
}

function RouteList({
  routes,
  selectedIndex,
  onSelect,
  reports = [],
  recommendation,
  now,
}: RouteListProps) {
  const fastest = fastestIndex(routes)
  const mostLights = mostLightsIndex(routes)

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
