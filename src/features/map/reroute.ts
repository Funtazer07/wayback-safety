import { lineLength, measureFromLine, metresFrom, type LngLat } from './geometry.ts'
import type { UserPosition } from './useUserPosition.ts'

// Decides on the phone when the walker has left the planned route. The positions themselves stay
// on the phone; only the latest one is sent, as the start of the new route.

// Assumption: all values below are guesses, to be tuned in the test walk with users.
// The route runs along the middle of the street, so the far pavement of a wide road is about 15 m
// off and GPS in a city is often 20 m out. 50 m is about a parallel street.
export const OFF_ROUTE_METRES = 50
// A less certain position could still be on the route.
export const MAX_ACCURACY_METRES = 30
// One wrong GPS jump should not change the route: about 25 m of walking.
export const OFF_ROUTE_MS = 20_000
// After a new route, or a failed try, the walker gets time before the app asks again.
export const RETRY_MS = 60_000
// Close to the end the walker may cross a square or courtyard to the door, away from any street.
export const NEAR_END_METRES = 100

export type RouteCheck = 'on' | 'off' | 'unsure'

export function checkRoute(route: LngLat[], position: UserPosition): RouteCheck {
  if (route.length < 2 || position.accuracy > MAX_ACCURACY_METRES) return 'unsure'
  const toMetres = metresFrom(route[0])
  const { distance } = measureFromLine(route.map(toMetres), toMetres(position.coordinates))
  return distance > OFF_ROUTE_METRES ? 'off' : 'on'
}

/**
 * How many seconds longer the new route takes than the rest of the old one, from the spot on the
 * old route nearest to where the new one starts. Null when the old walking time is not known.
 */
export function extraSeconds(
  oldRoute: LngLat[],
  oldSeconds: number | null,
  newRoute: { coordinates: LngLat[]; duration: number },
): number | null {
  if (!oldSeconds || oldRoute.length < 2 || newRoute.coordinates.length === 0) return null
  const toMetres = metresFrom(oldRoute[0])
  const line = oldRoute.map(toMetres)
  const length = lineLength(line)
  if (length === 0) return null
  const { along } = measureFromLine(line, toMetres(newRoute.coordinates[0]))
  const secondsLeft = ((length - along) / length) * oldSeconds
  return newRoute.duration - secondsLeft
}

function minutesText(minutes: number): string {
  return minutes === 1 ? '1 minute' : `${minutes} minutes`
}

/** The short reason shown as soon as the route changes, in the style of the route list. */
export function rerouteReason(extra: number | null): string {
  const parts = ['You left the planned route, so here is the quickest way from where you are.']

  if (extra !== null) {
    const minutes = Math.round(Math.abs(extra) / 60)
    if (minutes === 0) parts.push('It takes about as long as the planned way.')
    else if (extra > 0) parts.push(`It takes ${minutesText(minutes)} longer than planned.`)
    else parts.push(`It takes ${minutesText(minutes)} less than planned.`)
  }
  return parts.join(' ')
}

/**
 * One line a walker can read at a glance (SCRUM-153). The full reason stays one tap away.
 * Minutes are written short, like the arrival label under the map.
 */
export function rerouteSummary(extra: number | null): string {
  if (extra === null) return 'New route'
  const minutes = Math.round(Math.abs(extra) / 60)
  if (minutes === 0) return 'New route · about as long'
  return extra > 0 ? `New route · ${minutes} min longer` : `New route · ${minutes} min shorter`
}
