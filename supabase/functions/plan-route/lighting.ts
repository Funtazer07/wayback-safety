// Lamps per km along a route, for the safety score. A copy of the parts of
// src/features/map/geometry.ts and lamps.ts that the score needs, because the Supabase dashboard
// editor cannot import from other folders. lighting.test.ts checks that both give the same answer.

import type { LngLat } from './planRoute.ts'

type Rectangle = { south: number; west: number; north: number; east: number }

const lampExportUrl =
  'https://data.eindhoven.nl/api/explore/v2.1/catalog/datasets/data-openbare-verlichting/exports/geojson'

// Same as lampReach in src/features/map/lamps.ts.
export const lampReach = 5

const metresPerDegreeLatitude = 110540

function metresPerDegreeLongitude(latitude: number): number {
  return 111320 * Math.cos((latitude * Math.PI) / 180)
}

export function metresFrom([longitude0, latitude0]: LngLat): (point: LngLat) => [number, number] {
  const perLongitude = metresPerDegreeLongitude(latitude0)
  return ([longitude, latitude]) => [
    (longitude - longitude0) * perLongitude,
    (latitude - latitude0) * metresPerDegreeLatitude,
  ]
}

function distanceInMetres(from: LngLat, to: LngLat): number {
  const [x, y] = metresFrom(from)(to)
  return Math.hypot(x, y)
}

export function distanceFromLine(
  lineInMetres: [number, number][],
  [px, py]: [number, number],
): number {
  let nearest = Infinity
  for (let index = 0; index < lineInMetres.length - 1; index++) {
    const [ax, ay] = lineInMetres[index]
    const [bx, by] = lineInMetres[index + 1]
    const dx = bx - ax
    const dy = by - ay
    const length = Math.hypot(dx, dy)
    const share =
      length === 0
        ? 0
        : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (length * length)))
    nearest = Math.min(nearest, Math.hypot(px - (ax + share * dx), py - (ay + share * dy)))
  }
  return nearest
}

function lineLength(lineInMetres: [number, number][]): number {
  let length = 0
  for (let index = 0; index < lineInMetres.length - 1; index++) {
    const [ax, ay] = lineInMetres[index]
    const [bx, by] = lineInMetres[index + 1]
    length += Math.hypot(bx - ax, by - ay)
  }
  return length
}

export function rectanglesAlong(line: LngLat[], margin: number, pieceLength = 250): Rectangle[] {
  const marginLatitude = margin / metresPerDegreeLatitude
  const marginLongitude = margin / metresPerDegreeLongitude(line[0][1])
  const rectangles: Rectangle[] = []
  let piece: LngLat[] = [line[0]]
  let walked = 0

  for (let index = 1; index < line.length; index++) {
    piece.push(line[index])
    walked += distanceInMetres(line[index - 1], line[index])

    if (walked >= pieceLength || index === line.length - 1) {
      const longitudes = piece.map(([longitude]) => longitude)
      const latitudes = piece.map(([, latitude]) => latitude)
      rectangles.push({
        south: Math.min(...latitudes) - marginLatitude,
        west: Math.min(...longitudes) - marginLongitude,
        north: Math.max(...latitudes) + marginLatitude,
        east: Math.max(...longitudes) + marginLongitude,
      })
      piece = [line[index]]
      walked = 0
    }
  }
  return rectangles
}

export function placeOf([longitude, latitude]: LngLat): string {
  return `${longitude.toFixed(6)},${latitude.toFixed(6)}`
}

export function isOffAtNight(schedule: unknown): boolean {
  if (typeof schedule !== 'string') return false
  const text = schedule.toLowerCase()
  if (text.includes('sport') || text.includes('dag')) return true
  if ([...text.matchAll(/(\d+)\s*%/g)].some(([, level]) => Number(level) === 0)) return true
  return /\bin\s*\d+\s*lux/.test(text) && !text.includes('uit')
}

type LampFeature = {
  geometry?: { coordinates?: unknown }
  properties?: { schakelschema_lamp?: unknown }
}

function coordinatesOf(feature: LampFeature): LngLat | null {
  const coordinates = feature.geometry?.coordinates
  if (!Array.isArray(coordinates)) return null
  const [longitude, latitude] = coordinates
  return typeof longitude === 'number' && typeof latitude === 'number'
    ? [longitude, latitude]
    : null
}

export function lampsInUrl(rectangles: Rectangle[]): string {
  const where = rectangles
    .map(({ south, west, north, east }) => {
      const values = [south, west, north, east].map((value) => value.toFixed(6))
      return `in_bbox(geo_point_2d, ${values.join(', ')})`
    })
    .join(' OR ')
  const params = new URLSearchParams({ where, select: 'geo_point_2d,schakelschema_lamp' })
  return `${lampExportUrl}?${params}`
}

/** Working lamps (not off at night, not reported broken) within reach, per km of route. */
export function lampsPerKm(
  coordinates: LngLat[],
  answer: unknown,
  brokenPlaces: Set<string>,
): number {
  const toMetres = metresFrom(coordinates[0])
  const routeInMetres = coordinates.map(toMetres)
  const features = (answer as { features?: unknown } | null)?.features
  const working = new Set<string>()

  for (const feature of Array.isArray(features) ? (features as LampFeature[]) : []) {
    const point = coordinatesOf(feature)
    if (!point || isOffAtNight(feature.properties?.schakelschema_lamp)) continue
    const place = placeOf(point)
    if (working.has(place) || brokenPlaces.has(place)) continue
    if (distanceFromLine(routeInMetres, toMetres(point)) <= lampReach) working.add(place)
  }

  const length = lineLength(routeInMetres)
  return length > 0 ? working.size / (length / 1000) : 0
}

// Outside services sometimes stall for half a minute, so give up after a while and retry once.
const requestTimeout = 12_000

async function fetchOnce(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(requestTimeout)]),
  })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response.json()
}

export async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  try {
    return await fetchOnce(url, signal)
  } catch (error) {
    if (signal.aborted) throw error
    return fetchOnce(url, signal)
  }
}
