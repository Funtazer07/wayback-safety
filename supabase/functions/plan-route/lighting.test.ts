import { expect, test } from 'vitest'
import * as app from '../../../src/features/map/lamps.ts'
import * as appGeometry from '../../../src/features/map/geometry.ts'
import {
  distanceFromLine,
  isOffAtNight,
  lampReach,
  lampsInUrl,
  lampsPerKm,
  metresFrom,
  placeOf,
  rectanglesAlong,
} from './lighting.ts'
import type { LngLat } from './planRoute.ts'

// A walk along Kleine Berg, with lamps on both sides, one far away, one off at night and one broken.
const route: LngLat[] = [
  [5.4752, 51.4378],
  [5.4762, 51.4381],
  [5.4775, 51.4386],
  [5.4781, 51.4389],
]

function lamp(coordinates: LngLat, schedule = 'in15lux 100% - uit15lux') {
  return {
    geometry: { coordinates },
    properties: { schakelschema_lamp: schedule },
  }
}

const lamps = {
  features: [
    lamp([5.4757, 51.43795]),
    lamp([5.4757, 51.43795]),
    lamp([5.4768, 51.43835]),
    lamp([5.4778, 51.43875]),
    lamp([5.4762, 51.4395]),
    lamp([5.4771, 51.43845], 'in15lux 100% - 23:00 0% - uit15lux'),
    { geometry: {} },
  ],
}
const broken = new Set([placeOf([5.4778, 51.43875])])

test('the function counts the same lamps per km as the app', () => {
  const expected = app.measureRoute({ coordinates: route, duration: 0 }, lamps, broken).lampsPerKm

  expect(expected).toBeGreaterThan(0)
  expect(lampsPerKm(route, lamps, broken)).toBe(expected)
})

test('the function uses the same lamp reach and lamp request as the app', () => {
  const rectangles = rectanglesAlong(route, lampReach + 5)

  expect(lampReach).toBe(app.lampReach)
  expect(rectangles).toEqual(appGeometry.rectanglesAlong(route, app.lampReach + 5))
  expect(lampsInUrl(rectangles)).toBe(app.lampsInUrl(rectangles, 'geo_point_2d,schakelschema_lamp'))
})

test('the function measures distances to a route like the app', () => {
  const toMetres = metresFrom(route[0])
  const line = route.map(toMetres)
  const point = toMetres([5.4765, 51.439])

  expect(line).toEqual(route.map(appGeometry.metresFrom(route[0])))
  expect(distanceFromLine(line, point)).toBe(appGeometry.measureFromLine(line, point).distance)
})

test('the function reads the lamp schedules like the app', () => {
  const schedules = [
    'in15lux 100% - 22:00 50% - 7:00 100% - uit15lux',
    'in15lux 100% - 23:00 0% - uit15lux',
    'dagbrander',
    'sportverlichting',
    'in15lux',
    null,
  ]

  for (const schedule of schedules) {
    expect(isOffAtNight(schedule)).toBe(app.isOffAtNight(schedule))
  }
})
