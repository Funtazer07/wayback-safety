import type { ReactNode } from 'react'
import { darkStretchLength } from './lamps.ts'
import type { RouteReports } from './routeReports.ts'

type RouteDescriptionProps = {
  isMostLights: boolean
  isFastest: boolean
  brokenCount: number
  darkStretchCount: number
  children?: ReactNode
  reports?: RouteReports
}

function RouteDescription({
  isMostLights,
  isFastest,
  brokenCount,
  darkStretchCount,
  reports,
  children,
}: RouteDescriptionProps) {
  const description = isMostLights
    ? isFastest
      ? 'Better lighting, fast way'
      : 'Better lighting, longer way'
    : isFastest
      ? 'Fast way'
      : 'Longer way'

  return (
    <>
      <span className="route-description-group">
        <span className="route-description">{description}</span> {children}
      </span>
      <span className="route-tags">
        {darkStretchCount > 0 && (
          <span
            className="route-tag is-dark-stretch"
            title={`More than ${darkStretchLength} m without a registered street light. Marked with a moon on the map when this route is chosen.`}
          >
            {darkStretchCount === 1 ? '1 dark stretch' : `${darkStretchCount} dark stretches`}
          </span>
        )}
        {reports?.quietLabel && (
          <span
            className="route-tag is-quiet"
            title={`${reports.quietCount} nearby quiet/empty reports. “More quiet” means more such reports per km, not measured noise or crowd levels.`}
          >
            {reports.quietLabel}
          </span>
        )}
        {(reports?.darkCount ?? 0) > 0 && (
          <span className="route-tag is-dark">Less light reported</span>
        )}
        {(reports?.unsafeCount ?? 0) > 0 && (
          <span className="route-tag is-unsafe">Reported unsafe</span>
        )}
        {(reports?.brokenCount ?? brokenCount) > 0 && (
          <span className="route-tag is-broken">Broken light</span>
        )}
        {(reports?.otherCount ?? 0) > 0 && <span className="route-tag is-other">Other report</span>}
      </span>
    </>
  )
}

export default RouteDescription
