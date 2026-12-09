import { useEffect, useState } from 'react'
import type { PlaceReport } from '../reports/reports.ts'
import type { BrokenLight } from './brokenLights.ts'
import { isInEindhoven, type LngLat } from './geometry.ts'
import { getRecentReports } from './recentReports.ts'

// New reports from others show within 30 seconds, and at once when the list is opened or the phone
// is unlocked. A walker who was just warned about a spot should not wait 5 minutes to see it.
// Assumption: every 30 seconds keeps the requests few enough (one reload is two small queries).
export const RELOAD_EVERY_MS = 30_000

type RecentReportsInput = {
  placeReports: PlaceReport[]
  brokenLights: BrokenLight[]
  userPosition: LngLat | null
  route: LngLat[] | null
  reload: () => void
}

/** Recent reports near the user or the route; the ages and the reports themselves stay fresh. */
export function useRecentReports({
  placeReports,
  brokenLights,
  userPosition,
  route,
  reload,
}: RecentReportsInput) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    function refresh() {
      reload()
      setNow(new Date())
    }
    function refreshWhenShown() {
      if (document.visibilityState === 'visible') refresh()
    }
    const interval = window.setInterval(refresh, RELOAD_EVERY_MS)
    document.addEventListener('visibilitychange', refreshWhenShown)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshWhenShown)
    }
  }, [reload])

  const position = userPosition && isInEindhoven(userPosition) ? userPosition : null

  return {
    reports: getRecentReports(placeReports, brokenLights, position, route, now),
    canSearch: position !== null || (route !== null && route.length >= 2),
    now,
    reload,
  }
}
