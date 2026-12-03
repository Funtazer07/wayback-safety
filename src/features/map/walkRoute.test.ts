import { beforeEach, expect, test } from 'vitest'
import type { LngLat } from './geometry.ts'
import {
  clearWalkRoute,
  loadWalkRoute,
  loadWalkRoutePlannedAt,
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
  saveWalkRoute('walk-1', route)

  expect(loadWalkRoute('walk-1')).toEqual(route)
  expect(loadWalkRoute('walk-2')).toBeNull()
})

test('is gone once it is cleared', () => {
  saveWalkRoute('walk-1', route)

  clearWalkRoute()

  expect(loadWalkRoute('walk-1')).toBeNull()
})

test('broken saved data gives no route instead of an error', () => {
  localStorage.setItem('wayback.walkRoute', '{not json')

  expect(loadWalkRoute('walk-1')).toBeNull()
})

test('a route found during the walk remembers when it was planned, for the arrival time', () => {
  saveWalkRoute('walk-1', route, 300, new Date('2026-11-30T22:10:00'))

  expect(loadWalkRoutePlannedAt('walk-1')).toEqual(new Date('2026-11-30T22:10:00'))
  expect(loadWalkRoutePlannedAt('walk-2')).toBeNull()
})

test('the route planned before the walk has no planning time of its own', () => {
  saveWalkRoute('walk-1', route, 300)

  expect(loadWalkRoutePlannedAt('walk-1')).toBeNull()
})
