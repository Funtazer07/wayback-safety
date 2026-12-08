import { useState } from 'react'
import type { LngLat } from './geometry.ts'
import { checkRoute } from './reroute.ts'
import { nextTurn, type Turn, type UpcomingTurn } from './turns.ts'
import type { UserPosition } from './useUserPosition.ts'

type Memory = {
  route: LngLat[] | null
  turns: Turn[]
  position: UserPosition | null
  upcoming: UpcomingTurn | null
}

function work(
  route: LngLat[] | null,
  turns: Turn[],
  position: UserPosition | null,
  lastWalked: number | null,
) {
  return route ? nextTurn(route, turns, position?.coordinates ?? null, lastWalked) : null
}

/**
 * The next turn for the turn bar. It remembers how far along the route the walker was, so a route
 * that comes close to itself does not skip turns. Off the route there is no turn to give.
 */
export function useNextTurn(route: LngLat[] | null, turns: Turn[], position: UserPosition | null) {
  const [memory, setMemory] = useState<Memory>(() => ({
    route,
    turns,
    position,
    upcoming: work(route, turns, position, null),
  }))

  // Worked out once per new position or route, while rendering, instead of in an effect.
  if (memory.route !== route || memory.turns !== turns || memory.position !== position) {
    const lastWalked = memory.route === route ? (memory.upcoming?.walked ?? null) : null
    setMemory({ route, turns, position, upcoming: work(route, turns, position, lastWalked) })
  }

  const isOffRoute = route !== null && position !== null && checkRoute(route, position) === 'off'
  return { upcoming: memory.upcoming, isOffRoute }
}
