import { expect, test } from 'vitest'
import type { LngLat } from './geometry.ts'
import { checkRoute, extraSeconds, rerouteReason, rerouteSummary } from './reroute.ts'

// A straight route from west to east in Eindhoven, about 694 m long, planned as 600 seconds.
const route: LngLat[] = [
  [5.47, 51.44],
  [5.48, 51.44],
]

test('a walker on the far pavement of the street is still on the route', () => {
  // About 33 m north of the route.
  expect(checkRoute(route, { coordinates: [5.475, 51.4403], accuracy: 10 })).toBe('on')
})

test('a walker one street over is off the route', () => {
  // About 110 m north of the route.
  expect(checkRoute(route, { coordinates: [5.475, 51.441], accuracy: 10 })).toBe('off')
})

test('a position the phone is not sure about says nothing either way', () => {
  expect(checkRoute(route, { coordinates: [5.475, 51.441], accuracy: 80 })).toBe('unsure')
})

test('a new route from halfway that takes 8 minutes is 3 minutes longer than the rest', () => {
  // Halfway along the old route 300 of the 600 seconds are left.
  const newRoute = {
    coordinates: [
      [5.475, 51.441],
      [5.48, 51.44],
    ] as LngLat[],
    duration: 480,
  }

  expect(extraSeconds(route, 600, newRoute)).toBeCloseTo(180, 0)
})

test('without the old walking time the difference is unknown', () => {
  expect(extraSeconds(route, null, { coordinates: [[5.475, 51.441]], duration: 480 })).toBeNull()
})

test('the reason says why the route changed and how much longer it is', () => {
  expect(rerouteReason(180)).toBe(
    'You left the planned route, so here is the quickest way from where you are. ' +
      'It takes 3 minutes longer than planned.',
  )
})

test('the reason says a shorter way is shorter', () => {
  expect(rerouteReason(-60)).toBe(
    'You left the planned route, so here is the quickest way from where you are. ' +
      'It takes 1 minute less than planned.',
  )
})

test('the short line says how much longer or shorter the new route is', () => {
  expect(rerouteSummary(180)).toBe('New route · 3 min longer')
  expect(rerouteSummary(-60)).toBe('New route · 1 min shorter')
  expect(rerouteSummary(20)).toBe('New route · about as long')
  expect(rerouteSummary(null)).toBe('New route')
})
