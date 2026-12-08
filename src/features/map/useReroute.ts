import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { distanceInMetres, type LngLat } from './geometry.ts'
import {
  checkRoute,
  extraSeconds,
  NEAR_END_METRES,
  OFF_ROUTE_MS,
  rerouteReason,
  rerouteSummary,
  RETRY_MS,
} from './reroute.ts'
import { fetchRoutes, type Route } from './routes.ts'
import type { Turn } from './turns.ts'
import type { UserPosition } from './useUserPosition.ts'

export type NewRoute = {
  coordinates: LngLat[]
  seconds: number
  turns: Turn[]
  /** Compared with the rest of the old route; null when that walking time is not known. */
  extraSeconds: number | null
}

type RerouteInput = {
  route: LngLat[] | null
  routeSeconds: number | null
  position: UserPosition | null
  onNewRoute: (route: NewRoute) => void
}

function quickest(routes: Route[]): Route | undefined {
  return routes.reduce<Route | undefined>(
    (best, route) => (!best || route.duration < best.duration ? route : best),
    undefined,
  )
}

/**
 * Switches to a new route when the walker has been off the route for a short while. It takes the
 * quickest route, without a choice: after one wrong turn that one leads back to the old route,
 * and a new choice each time could send the walker around in circles.
 */
export function useReroute({ route, routeSeconds, position, onNewRoute }: RerouteInput) {
  const [notice, setNotice] = useState('')
  // Empty when there is no short form: a failure is shown in full and stays.
  const [summary, setSummary] = useState('')
  const offSince = useRef<number | null>(null)
  const nextTry = useRef(0)
  const request = useRef<AbortController | null>(null)
  // The new route starts on the nearest street. When the walker is far from any street, they are
  // "off" it straight away, so wait until they reach it before asking again.
  const isWaitingForRoute = useRef(false)

  useEffect(() => () => request.current?.abort(), [])

  async function findNewRoute(from: LngLat, oldRoute: LngLat[]) {
    const controller = new AbortController()
    request.current = controller
    try {
      const best = quickest(
        await fetchRoutes(from, oldRoute[oldRoute.length - 1], controller.signal),
      )
      if (!best) throw new Error('No walking route found')
      const extra = extraSeconds(oldRoute, routeSeconds, best)
      offSince.current = null
      isWaitingForRoute.current =
        checkRoute(best.coordinates, { coordinates: from, accuracy: 0 }) === 'off'
      setNotice(rerouteReason(extra))
      setSummary(rerouteSummary(extra))
      onNewRoute({
        coordinates: best.coordinates,
        seconds: best.duration,
        turns: best.turns ?? [],
        extraSeconds: extra,
      })
    } catch {
      if (controller.signal.aborted) return
      setSummary('')
      setNotice(
        'Could not find a new route. Check your connection; the app tries again in a minute.',
      )
    } finally {
      if (request.current === controller) request.current = null
      nextTry.current = Date.now() + RETRY_MS
    }
  }

  // The positions are not kept: only the moment the walker went off.
  const checkPosition = useEffectEvent((current: UserPosition) => {
    if (!route || request.current) return
    const check = checkRoute(route, current)
    if (check === 'unsure') return
    if (check === 'on') {
      offSince.current = null
      isWaitingForRoute.current = false
      return
    }
    if (isWaitingForRoute.current) return
    if (distanceInMetres(current.coordinates, route[route.length - 1]) <= NEAR_END_METRES) return
    const now = Date.now()
    offSince.current ??= now
    if (now - offSince.current >= OFF_ROUTE_MS && now >= nextTry.current) {
      findNewRoute(current.coordinates, route)
    }
  })

  useEffect(() => {
    if (position) checkPosition(position)
  }, [position])

  return {
    notice,
    summary,
    dismissNotice: () => {
      setNotice('')
      setSummary('')
    },
  }
}
