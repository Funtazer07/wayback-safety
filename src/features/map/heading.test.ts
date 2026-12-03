import { expect, test } from 'vitest'
import { arrowDirection, bearing, headingFrom, nextRoutePoint } from './heading.ts'

test('an iPhone gives the compass heading directly', () => {
  expect(headingFrom({ alpha: 10, absolute: false, webkitCompassHeading: 90 })).toBe(90)
})

test('Android gives an absolute alpha, which turns the other way round', () => {
  expect(headingFrom({ alpha: 0, absolute: true })).toBe(0)
  expect(headingFrom({ alpha: 90, absolute: true })).toBe(270)
  expect(headingFrom({ alpha: 270, absolute: true })).toBe(90)
})

test('without a compass there is no heading, so the map keeps the dot', () => {
  expect(headingFrom({ alpha: 120, absolute: false })).toBeNull()
  expect(headingFrom({ alpha: null, absolute: true })).toBeNull()
  // iPhone uses -1 when the compass is not ready yet.
  expect(headingFrom({ alpha: null, absolute: false, webkitCompassHeading: -1 })).toBeNull()
})

test('a phone held sideways counts the turn of the screen', () => {
  expect(headingFrom({ alpha: 0, absolute: true }, 90)).toBe(90)
  expect(headingFrom({ alpha: null, absolute: false, webkitCompassHeading: 300 }, 90)).toBe(30)
})

test('the heading moves in steps of 5 degrees, so small wobbles do not redraw the map', () => {
  expect(headingFrom({ alpha: null, absolute: false, webkitCompassHeading: 92 })).toBe(90)
  expect(headingFrom({ alpha: null, absolute: false, webkitCompassHeading: 93 })).toBe(95)
  expect(headingFrom({ alpha: null, absolute: false, webkitCompassHeading: 359 })).toBe(0)
})

const stratumseind: [number, number] = [5.4791, 51.4385]
// About 110 m north of Stratumseind.
const northOfIt: [number, number] = [5.4791, 51.4395]
// About 70 m east of Stratumseind.
const eastOfIt: [number, number] = [5.4801, 51.4385]

test('the bearing is measured clockwise from north', () => {
  expect(bearing(stratumseind, northOfIt)).toBeCloseTo(0)
  expect(bearing(stratumseind, eastOfIt)).toBeCloseTo(90)
})

test('the next route point is the one after the point the walker is closest to', () => {
  const route: [number, number][] = [stratumseind, northOfIt, eastOfIt]
  expect(nextRoutePoint(route, [5.4791, 51.4386])).toEqual(northOfIt)
  expect(nextRoutePoint(route, eastOfIt)).toEqual(eastOfIt)
})

const noClues = {
  compass: null,
  gpsHeading: null,
  lastStep: null,
  position: stratumseind,
  route: null,
}

test('the arrow follows the compass when the phone shares it', () => {
  expect(arrowDirection({ ...noClues, compass: 135, gpsHeading: 90 })).toBe(135)
})

test('without a compass the arrow points where the walker is going', () => {
  expect(arrowDirection({ ...noClues, gpsHeading: 92 })).toBe(90)
  expect(arrowDirection({ ...noClues, lastStep: { from: stratumseind, to: eastOfIt } })).toBe(90)
})

test('before the first steps the arrow points along the route', () => {
  expect(arrowDirection({ ...noClues, route: [stratumseind, northOfIt] })).toBe(0)
  expect(arrowDirection({ ...noClues, route: [stratumseind, eastOfIt] })).toBe(90)
})

test('with no clue at all the arrow still shows, pointing north like the map', () => {
  expect(arrowDirection(noClues)).toBe(0)
})
