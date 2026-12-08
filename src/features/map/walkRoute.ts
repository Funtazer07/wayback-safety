import type { LngLat } from './geometry.ts'
import { readTurns, type Turn } from './turns.ts'

// Kept on this phone only and erased when the walk ends: the start is often the user's home.
const storageKey = 'wayback.walkRoute'

export type PlannedRoute = {
  coordinates: LngLat[]
  seconds: number
  metres: number
  turns: Turn[]
  /** "Home", an address from the search bar, or a pin tapped on the map. */
  destinationLabel: string
}

type SavedRoute = {
  walkId: string
  coordinates: LngLat[]
  seconds?: number
  /** Set for a new route found during the walk; otherwise the walk's start counts. */
  plannedAt?: string
  turns?: Turn[]
}

type RouteToSave = {
  coordinates: LngLat[]
  seconds?: number
  plannedAt?: Date
  turns?: Turn[]
}

export function saveWalkRoute(
  walkId: string,
  { coordinates, seconds, plannedAt, turns = [] }: RouteToSave,
): void {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        walkId,
        coordinates,
        seconds,
        plannedAt: plannedAt?.toISOString(),
        turns,
      } satisfies SavedRoute),
    )
  } catch {
    // Storage is blocked (private mode): the walk shows no route.
  }
}

export function loadWalkRoute(walkId: string): LngLat[] | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(storageKey) ?? 'null',
    ) as Partial<SavedRoute> | null
    if (saved?.walkId !== walkId || !Array.isArray(saved.coordinates)) return null
    return saved.coordinates.length > 1 ? saved.coordinates : null
  } catch {
    return null
  }
}

export function loadWalkRouteSeconds(walkId: string): number | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(storageKey) ?? 'null',
    ) as Partial<SavedRoute> | null
    return saved?.walkId === walkId && typeof saved.seconds === 'number' ? saved.seconds : null
  } catch {
    return null
  }
}

export function loadWalkRoutePlannedAt(walkId: string): Date | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(storageKey) ?? 'null',
    ) as Partial<SavedRoute> | null
    if (saved?.walkId !== walkId || typeof saved.plannedAt !== 'string') return null
    const plannedAt = new Date(saved.plannedAt)
    return Number.isNaN(plannedAt.getTime()) ? null : plannedAt
  } catch {
    return null
  }
}

/** A route saved before turns existed simply has none. */
export function loadWalkRouteTurns(walkId: string): Turn[] {
  try {
    const saved = JSON.parse(
      localStorage.getItem(storageKey) ?? 'null',
    ) as Partial<SavedRoute> | null
    if (saved?.walkId !== walkId || !Array.isArray(saved.coordinates)) return []
    return readTurns(saved.turns, saved.coordinates.length)
  } catch {
    return []
  }
}

export function clearWalkRoute(): void {
  try {
    localStorage.removeItem(storageKey)
  } catch {}
}
