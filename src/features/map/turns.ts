import type { Turn, TurnKind } from '../../../supabase/functions/plan-route/planRoute.ts'
import { distanceInMetres, measureFromLine, metresFrom, type LngLat } from './geometry.ts'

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
      turn.at < pointCount,
  )
}

/** The next turn ahead of the walker, and how many metres along the route it still is. */
export function nextTurn(
  route: LngLat[],
  turns: Turn[],
  position: LngLat | null,
): { turn: Turn; metres: number } | null {
  if (route.length < 2 || turns.length === 0) return null
  const toMetres = metresFrom(route[0])
  const line = route.map(toMetres)
  const walked = position ? measureFromLine(line, toMetres(position)).along : 0

  let along = 0
  let index = 0
  for (const turn of [...turns].sort((first, second) => first.at - second.at)) {
    for (; index < turn.at; index++) along += distanceInMetres(route[index], route[index + 1])
    if (along > walked - PAST_TURN_METRES) {
      return { turn, metres: Math.max(0, Math.round(along - walked)) }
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
