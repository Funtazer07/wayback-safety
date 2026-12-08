import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import ReportPlaceSheet from '../reports/ReportPlaceSheet.tsx'
import ReportUndoBanner from '../reports/ReportUndoBanner.tsx'
import { usePendingReport } from '../reports/usePendingReport.ts'
import { isInEindhoven, type LngLat } from './geometry.ts'
import MapView from './MapView.tsx'
import type { CameraMove } from './moveCamera.ts'
import ReportSheets from './ReportSheets.tsx'
import { useReporting } from './useReporting.ts'
import RouteNotice from './RouteNotice.tsx'
import { useReroute, type NewRoute } from './useReroute.ts'
import TurnBar from './TurnBar.tsx'
import type { Turn } from './turns.ts'
import { useNextTurn } from './useNextTurn.ts'
import { compassNeedsPermission } from './compass.ts'
import CompassButton from './CompassButton.tsx'
import { useArrowDirection } from './useArrowDirection.ts'
import { useUserPosition } from './useUserPosition.ts'
import locationIcon from '../../assets/day/location.png'
import reportIcon from '../../assets/day/report.png'
import type { RecentReport } from './recentReports.ts'
import RecentReportsList from './RecentReportsList.tsx'
import { useRecentReports } from './useRecentReports.ts'
import './map.css'

type WalkMapProps = {
  sosControl?: ReactNode
  route: LngLat[] | null
  routeSeconds?: number | null
  turns?: Turn[]
  arrivalLabel?: string
  onNewRoute?: (route: NewRoute) => void
}

// One shared empty list: a new [] on every render would look like new turns each time.
const noTurns: Turn[] = []

function fitRoute(route: LngLat[]): CameraMove {
  return {
    id: Date.now(),
    kind: 'fit',
    coordinates: route,
    padding: { top: 48, bottom: 48, left: 32, right: 32 },
  }
}

function WalkMap({
  route,
  routeSeconds = null,
  turns = noTurns,
  arrivalLabel,
  sosControl,
  onNewRoute = () => {},
}: WalkMapProps) {
  const { position, isUnavailable, start } = useUserPosition()
  const { direction: heading, hasCompass } = useArrowDirection(position, route)
  const [isCompassDeclined, setIsCompassDeclined] = useState(false)
  const showCompassButton =
    position !== null && !hasCompass && !isCompassDeclined && compassNeedsPermission()
  const [thankYou, setThankYou] = useState('')
  const [isReportingPlace, setIsReportingPlace] = useState(false)
  const reporting = useReporting((_lights, message) => setThankYou(message))
  const pendingReport = usePendingReport(reporting.reloadPlaceReports)
  const [camera, setCamera] = useState<CameraMove | null>(() => (route ? fitRoute(route) : null))
  const hasMoved = useRef(route !== null)
  const shownRoute = useRef(route)
  const reroute = useReroute({ route, routeSeconds, position, onNewRoute })
  const { upcoming, isOffRoute } = useNextTurn(route, turns, position)
  const recent = useRecentReports({
    placeReports: reporting.placeReports,
    brokenLights: reporting.brokenLights,
    userPosition: position?.coordinates ?? null,
    route,
    reload: reporting.reloadReports,
  })

  useEffect(() => start(), [start])

  useEffect(() => {
    if (!route || route === shownRoute.current) return
    shownRoute.current = route
    setCamera(fitRoute(route))
  }, [route])

  useEffect(() => {
    if (hasMoved.current || !position || !isInEindhoven(position.coordinates)) return
    hasMoved.current = true
    setCamera({ id: Date.now(), kind: 'centre', centre: position.coordinates, zoom: 17 })
  }, [position])

  function showRecentReport(report: RecentReport) {
    setCamera({ id: Date.now(), kind: 'centre', centre: report.coordinates, zoom: 17 })
    if (report.kind === 'broken_light') reporting.showLight(report.id)
    else reporting.showPlaceReport(report.id)
  }

  return (
    <div className="map-area">
      <MapView
        position={position}
        heading={heading}
        brokenLights={reporting.brokenLights}
        placeReports={reporting.placeReports}
        routes={route ? [{ coordinates: route }] : []}
        destination={route?.at(-1) ?? null}
        foundLamp={reporting.menu?.state === 'found' ? reporting.menu.lamp.coordinates : null}
        camera={camera}
        onTap={() => {
          reporting.closeAll()
          setThankYou('')
        }}
        onHold={(point) => {
          setThankYou('')
          reporting.startReport(point)
        }}
        onBrokenLightTap={reporting.showLight}
        onPlaceReportTap={reporting.showPlaceReport}
      />
      {(upcoming || thankYou || reroute.notice || pendingReport.current) && (
        <div className="map-top">
          {upcoming && (
            <TurnBar turn={upcoming.turn} metres={upcoming.metres} isOffRoute={isOffRoute} />
          )}
          <ReportUndoBanner pending={pendingReport} />
          {thankYou && (
            <p className="map-toast" role="status">
              {thankYou}
            </p>
          )}
          {reroute.notice && <RouteNotice text={reroute.notice} onClose={reroute.dismissNotice} />}
        </div>
      )}
      {!reporting.isSheetOpen && !isReportingPlace && (
        <div className="map-recent-reports">
          <RecentReportsList
            reports={recent.reports}
            canSearch={recent.canSearch}
            now={recent.now}
            onSelect={showRecentReport}
          />
        </div>
      )}
      {arrivalLabel && !reporting.isSheetOpen && <p className="map-arrival">{arrivalLabel}</p>}
      {!reporting.isSheetOpen && (
        <div className="map-actions">
          {showCompassButton && <CompassButton onDeclined={() => setIsCompassDeclined(true)} />}
          {sosControl && <div className="map-sos-control">{sosControl}</div>}
          {position && (
            <button
              type="button"
              className="map-locate"
              aria-label="My location"
              onClick={() =>
                setCamera({
                  id: Date.now(),
                  kind: 'centre',
                  centre: position.coordinates,
                  zoom: 17,
                })
              }
            >
              <img src={locationIcon} alt="" />
            </button>
          )}
          {/* SCRUM-96: one tap opens the report form for the spot where the user is now. */}
          <button
            type="button"
            className="map-report"
            aria-label="Report"
            onClick={() => {
              setThankYou('')
              setIsReportingPlace(true)
            }}
          >
            <img src={reportIcon} alt="" />
          </button>
        </div>
      )}
      <div className="map-bottom">
        <ReportSheets reporting={reporting} />
      </div>
      {/* Placed on the page itself: inside the map's own layer the walk panel would show through. */}
      {isReportingPlace &&
        createPortal(
          <ReportPlaceSheet
            position={position?.coordinates ?? null}
            isLocationOff={isUnavailable}
            onClose={() => setIsReportingPlace(false)}
            onSend={(report) => {
              setIsReportingPlace(false)
              pendingReport.start(report)
            }}
          />,
          document.body,
        )}
    </div>
  )
}

export default WalkMap
