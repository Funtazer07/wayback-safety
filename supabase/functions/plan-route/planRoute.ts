// What plan-route asks OpenRouteService and how it reads the answer. No Deno imports, so Vitest can
// test it. It stays next to index.ts because the Supabase dashboard editor cannot import from other
// folders.

/** Longitude first, as in GeoJSON. */
export type LngLat = [longitude: number, latitude: number]

export type Profile = 'foot-walking' | 'cycling-regular'

export type TurnKind =
  | 'left'
  | 'right'
  | 'slight-left'
  | 'slight-right'
  | 'sharp-left'
  | 'sharp-right'
  | 'keep-left'
  | 'keep-right'
  | 'straight'
  | 'u-turn'
  | 'roundabout'
  | 'arrive'

/** One turn on the route. `at` is the index in the route's coordinates where it happens. */
export type Turn = {
  kind: TurnKind
  /** Empty when the path has no name. */
  street: string
  at: number
  /** Only on a roundabout: which exit to take, counted from where the walker enters. */
  exit?: number
}

/** distance in metres, duration in seconds of walking. */
export type PlannedRoute = {
  coordinates: LngLat[]
  distance: number
  duration: number
  turns: Turn[]
}

// OpenRouteService's step types. "Depart" (11) and "leave the roundabout" (8) are not a turn to show.
const turnKinds: Partial<Record<number, TurnKind>> = {
  0: 'left',
  1: 'right',
  2: 'sharp-left',
  3: 'sharp-right',
  4: 'slight-left',
  5: 'slight-right',
  6: 'straight',
  7: 'roundabout',
  9: 'u-turn',
  10: 'arrive',
  12: 'keep-left',
  13: 'keep-right',
}

// Must match eindhovenBounds in src/features/map/geometry.ts. Keeps our free quota for Eindhoven.
const eindhovenBounds: [LngLat, LngLat] = [
  [5.35, 51.35],
  [5.6, 51.53],
]

// Assumption: 5 km/h, to give the cycle-network route a walking time.
const walkingMetresPerSecond = 5000 / 3600

function isLngLat(value: unknown): value is LngLat {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((number) => typeof number === 'number' && Number.isFinite(number))
  )
}

function isInEindhoven([longitude, latitude]: LngLat): boolean {
  const [[west, south], [east, north]] = eindhovenBounds
  return longitude >= west && longitude <= east && latitude >= south && latitude <= north
}

/** The phone sends { from, to }. Anything else, or a spot outside Eindhoven, is refused. */
export function readTrip(body: unknown): { from: LngLat; to: LngLat } | null {
  const { from, to } = (body ?? {}) as { from?: unknown; to?: unknown }
  if (!isLngLat(from) || !isLngLat(to)) return null
  if (!isInEindhoven(from) || !isInEindhoven(to)) return null
  return { from, to }
}

/** Walking gets up to three different routes; cycling only its best one. */
export function directionsRequest(profile: Profile, from: LngLat, to: LngLat) {
  return {
    coordinates: [from, to],
    instructions: true,
    ...(profile === 'foot-walking' && {
      // Assumption: the service's suggested values; a higher share_factor gives more overlap.
      alternative_routes: { target_count: 3, share_factor: 0.6, weight_factor: 1.4 },
    }),
  }
}

type Step = { type?: unknown; name?: unknown; way_points?: unknown; exit_number?: unknown }

type DirectionsAnswer = {
  features?: {
    geometry?: { coordinates?: unknown }
    properties?: {
      summary?: { distance?: number; duration?: number }
      segments?: { steps?: Step[] }[]
    }
  }[]
}

/** Only the kind of turn, the street and where it is. The service's own sentences are not used. */
export function turnsFromSegments(segments: { steps?: Step[] }[] = [], pointCount = 0): Turn[] {
  const turns: Turn[] = []
  for (const step of segments.flatMap((segment) => segment.steps ?? [])) {
    const kind = typeof step.type === 'number' ? turnKinds[step.type] : undefined
    const at = Array.isArray(step.way_points) ? step.way_points[0] : undefined
    if (!kind || typeof at !== 'number' || !Number.isInteger(at) || at < 0 || at >= pointCount) {
      continue
    }
    // The service writes "-" for a path without a name.
    const street = typeof step.name === 'string' && step.name !== '-' ? step.name.trim() : ''
    const exit = step.exit_number
    const hasExit = kind === 'roundabout' && Number.isInteger(exit) && (exit as number) > 0
    turns.push(hasExit ? { kind, street, at, exit: exit as number } : { kind, street, at })
  }
  return turns
}

/** The cycle route's own time is for cycling, so it gets a walking time from its length. */
export function routesFromAnswer(answer: unknown, profile: Profile): PlannedRoute[] {
  const routes: PlannedRoute[] = []
  for (const feature of (answer as DirectionsAnswer | null)?.features ?? []) {
    const coordinates = feature.geometry?.coordinates
    const distance = feature.properties?.summary?.distance ?? 0
    const duration = feature.properties?.summary?.duration ?? 0
    if (!Array.isArray(coordinates) || !coordinates.every(isLngLat) || coordinates.length < 2) {
      continue
    }
    routes.push({
      coordinates,
      distance,
      duration: profile === 'foot-walking' ? duration : distance / walkingMetresPerSecond,
      turns: turnsFromSegments(feature.properties?.segments, coordinates.length),
    })
  }
  return routes
}

/**
 * 404 means OpenRouteService found no route, for example to a spot far from any street. That is an
 * answer, not a failure. 403 and 429 mean the daily or per-minute limit is used up.
 */
export function outcomeOf(status: number): 'routes' | 'no-route' | 'busy' | 'failed' {
  if (status >= 200 && status < 300) return 'routes'
  if (status === 404) return 'no-route'
  if (status === 403 || status === 429) return 'busy'
  return 'failed'
}
