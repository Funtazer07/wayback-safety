import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { LngLat } from './geometry.ts'
import { checkRoute, extraSeconds, OFF_ROUTE_MS, rerouteReason, RETRY_MS } from './reroute.ts'
import { fetchRoutes } from './routes.ts'
import type { UserPosition } from './useUserPosition.ts'

export type NewRoute = {
  coordinates: LngLat[]
  seconds: number
  /** Compared with the rest of the old route; null when that walking time is not known. */
  extraSeconds: number | null
}

type RerouteInput = {
  route: LngLat[] | null
  routeSeconds: number | null
  position: UserPosition | null
  onNewRoute: (route: NewRoute) => void
}

/**
 * Switches to a new route when the walker has been off the route for a short while. It takes the
 * planner's first route, without a choice: after one wrong turn that one leads back to the old
 * route, and a new choice each time could send the walker around in circles.
 */
export function useReroute({ route, routeSeconds, position, onNewRoute }: RerouteInput) {
  const [notice, setNotice] = useState('')
  const offSince = useRef<number | null>(null)
  const nextTry = useRef(0)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function findNewRoute(from: LngLat, oldRoute: LngLat[]) {
    const controller = new AbortController()
    request.current = controller
    try {
      const [first] = await fetchRoutes(from, oldRoute[oldRoute.length - 1], controller.signal)
      if (!first) throw new Error('No walking route found')
      const extra = extraSeconds(oldRoute, routeSeconds, first)
      offSince.current = null
      setNotice(rerouteReason(extra))
      onNewRoute({ coordinates: first.coordinates, seconds: first.duration, extraSeconds: extra })
    } catch {
      if (controller.signal.aborted) return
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
      return
    }
    const now = Date.now()
    offSince.current ??= now
    if (now - offSince.current >= OFF_ROUTE_MS && now >= nextTry.current) {
      findNewRoute(current.coordinates, route)
    }
  })

  useEffect(() => {
    if (position) checkPosition(position)
  }, [position])

  return { notice, dismissNotice: () => setNotice('') }
}
