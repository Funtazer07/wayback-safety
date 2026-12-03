import { distanceInMetres, metresFrom, type LngLat } from './geometry.ts'

/** What a deviceorientation event tells about the compass. iPhone adds webkitCompassHeading. */
export type OrientationReading = {
  alpha: number | null
  absolute: boolean
  webkitCompassHeading?: number
}

// Assumption: 5° steps are precise enough for an arrow, and stop the map redrawing on every
// tiny wobble of the phone.
const STEP = 5

function inSteps(degrees: number): number {
  const rounded = Math.round(degrees / STEP) * STEP
  return ((rounded % 360) + 360) % 360
}

/**
 * Where the top of the screen points, in degrees clockwise from north, or null when the phone does
 * not know north. screenAngle is how far the screen is turned (0 when held upright).
 */
export function headingFrom(reading: OrientationReading, screenAngle = 0): number | null {
  let heading: number
  if (typeof reading.webkitCompassHeading === 'number' && reading.webkitCompassHeading >= 0) {
    heading = reading.webkitCompassHeading
  } else if (reading.absolute && reading.alpha !== null) {
    // alpha turns the other way round: counter-clockwise from north.
    heading = 360 - reading.alpha
  } else {
    // A relative alpha starts wherever the phone happened to point, so it is no compass.
    return null
  }
  return inSteps(heading + screenAngle)
}

/** The direction from one point to another, in degrees clockwise from north. */
export function bearing(from: LngLat, to: LngLat): number {
  const [x, y] = metresFrom(from)(to)
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360
}

/** The route point after the one closest to the walker: where the route goes next. */
export function nextRoutePoint(route: LngLat[], position: LngLat): LngLat | null {
  if (route.length < 2) return null
  let closest = 0
  route.forEach((point, index) => {
    if (distanceInMetres(position, point) < distanceInMetres(position, route[closest])) {
      closest = index
    }
  })
  return route[Math.min(closest + 1, route.length - 1)]
}

// Assumption: below 5 m, two GPS fixes differ mostly by GPS noise, not by walking.
export const MIN_STEP_METRES = 5

type DirectionClues = {
  /** From the compass, when the phone shares it without asking (Android). */
  compass: number | null
  /** From the GPS, only while moving. */
  gpsHeading: number | null
  /** The last two positions at least MIN_STEP_METRES apart. */
  lastStep: { from: LngLat; to: LngLat } | null
  position: LngLat
  route: LngLat[] | null
}

/** Where the arrow points: the best clue first, and always some direction. */
export function arrowDirection(clues: DirectionClues): number {
  if (clues.compass !== null) return clues.compass
  if (clues.gpsHeading !== null) return inSteps(clues.gpsHeading)
  if (clues.lastStep) return inSteps(bearing(clues.lastStep.from, clues.lastStep.to))
  const next = clues.route ? nextRoutePoint(clues.route, clues.position) : null
  if (next && distanceInMetres(clues.position, next) > 0) {
    return inSteps(bearing(clues.position, next))
  }
  // Nothing known yet: north, like the top of the map.
  return 0
}
