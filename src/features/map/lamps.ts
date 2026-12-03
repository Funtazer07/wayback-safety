import { fetchJson } from './fetchJson.ts'
import {
  distanceInMetres,
  lineLength,
  measureFromLine,
  metresFrom,
  placeOf,
  rectangleAround,
  rectanglesAlong,
  sliceLine,
  type LngLat,
  type Rectangle,
} from './geometry.ts'
import type { Route } from './routes.ts'

// A register of where lamps stand, not whether they are on.
const lampExportUrl =
  'https://data.eindhoven.nl/api/explore/v2.1/catalog/datasets/data-openbare-verlichting/exports/geojson'

// Assumption: 5 m. Wider also counted lamps on a parallel road; 3 m missed most normal streets.
export const lampReach = 5
// Assumption: 20 m, so lamps across a wide main road still light the walker. Tested on 56 routes:
// beyond 20 m almost half of the extra lamps stood on another street. Only used to find dark
// stretches, so lamps on a parallel road do not raise the light count.
export const darkStretchReach = 20
// Assumption: forgiving, because the user cannot see the lamps on the map.
export const reportReach = 30
// Assumption: 50 m without a counted lamp, to check again with users.
export const darkStretchLength = 50

export type Lamp = {
  lampId: string
  coordinates: LngLat
  street: string
  /** As printed on the post. */
  number: string
}

export type DarkStretch = {
  /** In metres. */
  length: number
  coordinates: LngLat[]
}

export type MeasuredRoute = Route & {
  length: number
  lampCount: number
  brokenCount: number
  lampsPerKm: number
  /** In metres. */
  longestDark: number
  darkStretches: DarkStretch[]
}

type LampFeature = {
  geometry?: { coordinates?: unknown }
  properties?: {
    objectid?: unknown
    straatnaam?: unknown
    identificatie?: unknown
    schakelschema_lamp?: unknown
  }
}

/**
 * The register's switching schedule, for example "in15lux 100% - 22:00 50% - 7:00 100% - uit15lux".
 * True for lamps the municipality keeps off for (part of) the night: 0% at some time, switched off
 * at a clock time instead of at daylight, lit only by day, or sports lighting on request.
 * Dimming alone is not "off": a dimmed lamp still gives light.
 */
export function isOffAtNight(schedule: unknown): boolean {
  if (typeof schedule !== 'string') return false
  const text = schedule.toLowerCase()
  if (text.includes('sport') || text.includes('dag')) return true
  if ([...text.matchAll(/(\d+)\s*%/g)].some(([, level]) => Number(level) === 0)) return true
  return /\bin\s*\d+\s*lux/.test(text) && !text.includes('uit')
}

function featuresOf(answer: unknown): LampFeature[] {
  const features = (answer as { features?: unknown } | null)?.features
  return Array.isArray(features) ? features : []
}

function coordinatesOf(feature: LampFeature): LngLat | null {
  const coordinates = feature.geometry?.coordinates
  if (!Array.isArray(coordinates)) return null
  const [longitude, latitude] = coordinates
  return typeof longitude === 'number' && typeof latitude === 'number'
    ? [longitude, latitude]
    : null
}

function inRectangle({ south, west, north, east }: Rectangle): string {
  const values = [south, west, north, east].map((value) => value.toFixed(6))
  return `in_bbox(geo_point_2d, ${values.join(', ')})`
}

export function lampsInUrl(rectangles: Rectangle[], fields: string): string {
  const params = new URLSearchParams({
    where: rectangles.map(inRectangle).join(' OR '),
    select: fields,
  })
  return `${lampExportUrl}?${params}`
}

export function measureRoute(
  route: Route,
  answer: unknown,
  brokenPlaces: Set<string>,
): MeasuredRoute {
  const toMetres = metresFrom(route.coordinates[0])
  const routeInMetres = route.coordinates.map(toMetres)
  const seen = new Set<string>()
  const working = new Set<string>()
  const broken = new Set<string>()
  // Where along the route each working lamp within darkStretchReach stands, in metres.
  const lightSpots: number[] = []

  for (const feature of featuresOf(answer)) {
    const coordinates = coordinatesOf(feature)
    if (!coordinates || isOffAtNight(feature.properties?.schakelschema_lamp)) continue
    const place = placeOf(coordinates)
    if (seen.has(place)) continue
    seen.add(place)

    const { distance, along } = measureFromLine(routeInMetres, toMetres(coordinates))
    const counted = distance <= lampReach
    if (brokenPlaces.has(place)) {
      if (counted) broken.add(place)
      continue
    }
    if (counted) working.add(place)
    if (distance <= darkStretchReach) lightSpots.push(along)
  }

  const length = lineLength(routeInMetres)
  const spots = [0, ...lightSpots.sort((first, second) => first - second), length]
  let longestDark = 0
  const darkStretches: DarkStretch[] = []
  for (let index = 1; index < spots.length; index++) {
    const gap = spots[index] - spots[index - 1]
    longestDark = Math.max(longestDark, gap)
    if (gap > darkStretchLength) {
      darkStretches.push({
        length: gap,
        coordinates: sliceLine(route.coordinates, spots[index - 1], spots[index]),
      })
    }
  }

  return {
    ...route,
    length,
    lampCount: working.size,
    brokenCount: broken.size,
    lampsPerKm: length > 0 ? working.size / (length / 1000) : 0,
    longestDark,
    darkStretches,
  }
}

export async function measureRouteLamps(
  route: Route,
  brokenPlaces: Set<string>,
  signal: AbortSignal,
): Promise<MeasuredRoute> {
  const url = lampsInUrl(
    rectanglesAlong(route.coordinates, darkStretchReach + 5),
    'geo_point_2d,schakelschema_lamp',
  )
  return measureRoute(route, await fetchJson(url, signal), brokenPlaces)
}

export function nearestLamp(point: LngLat, answer: unknown): Lamp | null {
  let nearest: { lamp: Lamp; distance: number } | null = null
  for (const feature of featuresOf(answer)) {
    const coordinates = coordinatesOf(feature)
    if (!coordinates) continue
    const distance = distanceInMetres(point, coordinates)
    if (distance > reportReach || (nearest && distance >= nearest.distance)) continue
    const properties = feature.properties ?? {}
    nearest = {
      distance,
      lamp: {
        lampId: String(properties.objectid ?? ''),
        coordinates,
        street: typeof properties.straatnaam === 'string' ? properties.straatnaam : '',
        number: typeof properties.identificatie === 'string' ? properties.identificatie : '',
      },
    }
  }
  return nearest?.lamp ?? null
}

export async function findLampNear(point: LngLat): Promise<Lamp | null> {
  const url = lampsInUrl(
    [rectangleAround(point, reportReach)],
    'objectid,straatnaam,identificatie,geo_point_2d',
  )
  return nearestLamp(point, await fetchJson(url))
}

export function describeLamp(lamp: Lamp): string {
  if (!lamp.street) return 'The nearest street light'
  return lamp.number ? `${lamp.street}, number ${lamp.number}` : lamp.street
}
