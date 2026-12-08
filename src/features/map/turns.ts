import type { Turn, TurnKind } from '../../../supabase/functions/plan-route/planRoute.ts'
import { metresFrom, type LngLat } from './geometry.ts'
import { OFF_ROUTE_METRES } from './reroute.ts'

export type { Turn, TurnKind }

const turnKinds: TurnKind[] = [
  'left',
  'right',
  'slight-left',
  'slight-right',
  'sharp-left',
  'sharp-right',
  'keep-left',
  'keep-right',
  'straight',
  'u-turn',
  'roundabout',
  'arrive',
]

// Assumption: a turn stays on screen until the walker is 10 m past it, so GPS that lags a little
// does not skip it before they have made it.
export const PAST_TURN_METRES = 10

/** Keeps only turns the app understands, on a point that is really on the route. */
export function readTurns(value: unknown, pointCount: number): Turn[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (turn): turn is Turn =>
      typeof turn === 'object' &&
      turn !== null &&
      turnKinds.includes(turn.kind) &&
      typeof turn.street === 'string' &&
      Number.isInteger(turn.at) &&
      turn.at >= 0 &&
      turn.at < pointCount &&
      (turn.exit === undefined || (Number.isInteger(turn.exit) && turn.exit > 0)),
  )
}

// Assumption: between two GPS fixes a walker moves less than 150 m forward, and GPS noise puts
// them at most 30 m back. A route that comes close to itself (a loop, a street walked twice) is
// then not mistaken for its other part.
const SEARCH_BEHIND_METRES = 30
const SEARCH_AHEAD_METRES = 150

/**
 * How far along the route the walker is, in metres. Near the last known spot first; only when
 * nothing there is close (a long GPS gap) the whole route.
 */
export function walkedAlong(
  line: [number, number][],
  [px, py]: [number, number],
  lastWalked: number | null,
): number {
  let nearest = { distance: Infinity, along: 0 }
  let nearestInWindow = { distance: Infinity, along: 0 }
  let start = 0
  for (let index = 0; index < line.length - 1; index++) {
    const [ax, ay] = line[index]
    const [bx, by] = line[index + 1]
    const [dx, dy] = [bx - ax, by - ay]
    const length = Math.hypot(dx, dy)
    const share =
      length === 0
        ? 0
        : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (length * length)))
    const spot = {
      distance: Math.hypot(px - (ax + share * dx), py - (ay + share * dy)),
      along: start + share * length,
    }
    if (spot.distance < nearest.distance) nearest = spot
    const isInWindow =
      lastWalked !== null &&
      spot.along >= lastWalked - SEARCH_BEHIND_METRES &&
      spot.along <= lastWalked + SEARCH_AHEAD_METRES
    if (isInWindow && spot.distance < nearestInWindow.distance) nearestInWindow = spot
    start += length
  }
  return nearestInWindow.distance <= OFF_ROUTE_METRES ? nearestInWindow.along : nearest.along
}

export type UpcomingTurn = {
  turn: Turn
  /** Along the route, from the walker to the turn. */
  metres: number
  /** How far along the route the walker is; passed back in on the next fix. */
  walked: number
}

/** The next turn ahead of the walker, and how many metres along the route it still is. */
export function nextTurn(
  route: LngLat[],
  turns: Turn[],
  position: LngLat | null,
  lastWalked: number | null = null,
): UpcomingTurn | null {
  if (route.length < 2 || turns.length === 0) return null
  const toMetres = metresFrom(route[0])
  const line = route.map(toMetres)
  const walked = position ? walkedAlong(line, toMetres(position), lastWalked) : (lastWalked ?? 0)

  // Measured on the same flat line as `walked`, so both distances match.
  let along = 0
  let index = 0
  for (const turn of [...turns].sort((first, second) => first.at - second.at)) {
    for (; index < turn.at; index++) {
      along += Math.hypot(line[index + 1][0] - line[index][0], line[index + 1][1] - line[index][1])
    }
    if (along > walked - PAST_TURN_METRES) {
      return { turn, metres: Math.max(0, Math.round(along - walked)), walked }
    }
  }
  return null
}

/** Rounded like a navigation app: closer means more precise. */
export function roundedDistance(metres: number): { value: number; unit: 'm' | 'km' } | null {
  // Assumption: within 15 m the walker is at the turn, so the bar says "Now".
  if (metres <= 15) return null
  if (metres < 100) return { value: Math.round(metres / 10) * 10, unit: 'm' }
  if (metres < 975) return { value: Math.round(metres / 50) * 50, unit: 'm' }
  return { value: Math.round(metres / 100) / 10, unit: 'km' }
}

/**
 * For a turn onto a path without a name: the next street the route goes onto, so the turn bar can
 * say which way ("towards Imkerstraat"). In the SCRUM-153 test a walker stopped at "Turn left"
 * without a name, because two paths went left. Empty when no later turn has a street.
 */
export function streetAfter(turns: Turn[], turn: Turn): string {
  const later = turns
    .filter((other) => other.at > turn.at && other.street !== '')
    .sort((first, second) => first.at - second.at)
  return later[0]?.street ?? ''
}
