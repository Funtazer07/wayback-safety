import { beforeEach, expect, test } from 'vitest'
import type { LngLat } from './geometry.ts'
import {
  clearWalkRoute,
  loadWalkRoute,
  loadWalkRoutePlannedAt,
  loadWalkRouteTurns,
  saveWalkRoute,
} from './walkRoute.ts'

// From Stratumseind to the station.
const route: LngLat[] = [
  [5.4791, 51.4385],
  [5.4797, 51.4433],
]

beforeEach(() => {
  localStorage.clear()
})

test('the route belongs to the walk it was saved for', () => {
  saveWalkRoute('walk-1', { coordinates: route })

  expect(loadWalkRoute('walk-1')).toEqual(route)
  expect(loadWalkRoute('walk-2')).toBeNull()
})

test('is gone once it is cleared', () => {
  saveWalkRoute('walk-1', { coordinates: route })

  clearWalkRoute()

  expect(loadWalkRoute('walk-1')).toBeNull()
})

test('broken saved data gives no route instead of an error', () => {
  localStorage.setItem('wayback.walkRoute', '{not json')

  expect(loadWalkRoute('walk-1')).toBeNull()
  expect(loadWalkRouteTurns('walk-1')).toEqual([])
})

test('a route found during the walk remembers when it was planned, for the arrival time', () => {
  saveWalkRoute('walk-1', {
    coordinates: route,
    seconds: 300,
    plannedAt: new Date('2026-11-30T22:10:00'),
  })

  expect(loadWalkRoutePlannedAt('walk-1')).toEqual(new Date('2026-11-30T22:10:00'))
  expect(loadWalkRoutePlannedAt('walk-2')).toBeNull()
})

test('the route planned before the walk has no planning time of its own', () => {
  saveWalkRoute('walk-1', { coordinates: route, seconds: 300 })

  expect(loadWalkRoutePlannedAt('walk-1')).toBeNull()
})

test('the turns are kept with the route of the walk', () => {
  const turns = [{ kind: 'arrive' as const, street: '', at: 1 }]
  saveWalkRoute('walk-1', { coordinates: route, turns })

  expect(loadWalkRouteTurns('walk-1')).toEqual(turns)
  expect(loadWalkRouteTurns('walk-2')).toEqual([])
})
