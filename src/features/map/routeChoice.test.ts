import { expect, test } from 'vitest'
import type { MeasuredRoute } from './lamps.ts'
import { fastestIndex, mostLightsFirst, mostLightsIndex, recommendRoute } from './routeChoice.ts'

function route(duration: number, lampsPerKm: number, longestDark = 100): MeasuredRoute {
  return {
    coordinates: [],
    duration,
    length: 1000,
    lampCount: lampsPerKm,
    brokenCount: 0,
    lampsPerKm,
    longestDark,
    darkStretches: [],
  }
}

test('finds the fastest route and the one with the most street lights', () => {
  const routes = [route(660, 27), route(840, 79), route(670, 26)]

  expect(fastestIndex(routes)).toBe(0)
  expect(mostLightsIndex(routes)).toBe(1)
})

test('on a tie in lights, the route with the shortest dark piece wins', () => {
  expect(mostLightsIndex([route(600, 40, 300), route(600, 40, 90)])).toBe(1)
})

test('puts the route with the most street lights first', () => {
  const routes = [route(660, 27), route(840, 79)]

  expect(mostLightsFirst(routes).map((each) => each.lampsPerKm)).toEqual([79, 27])
})

const now = new Date('2026-12-02T22:00:00Z')
const onStreet = (duration: number, lamps: number, latitude: number): MeasuredRoute => ({
  ...route(duration, lamps),
  coordinates: [
    [5.46, latitude],
    [5.48, latitude],
  ],
})
const unsafe = {
  id: 'unsafe',
  category: 'unsafe' as const,
  coordinates: [5.47, 51.44] as [number, number],
  reportedAt: new Date(+now - 3_600_000),
}

test('the research example avoids a recent unsafe report within the time limit', () => {
  const routes = [onStreet(1080, 90, 51.44), onStreet(1260, 30, 51.45), onStreet(1500, 100, 51.46)]
  const result = recommendRoute(
    routes,
    [
      unsafe,
      {
        ...unsafe,
        id: 'dark',
        category: 'dark_area',
        coordinates: [5.47, 51.45],
        reportedAt: new Date(+now - 5 * 24 * 3_600_000),
      },
    ],
    now,
  )
  expect(result.index).toBe(1)
  expect(result.extraSeconds).toBe(180)
  expect(result.avoidedReport?.id).toBe('unsafe')
})

test('the 25 percent and five minute limits both apply, including their boundaries', () => {
  expect(recommendRoute([route(600, 10), route(750, 50)], [], now).index).toBe(1)
  expect(recommendRoute([route(600, 10), route(751, 50)], [], now).index).toBe(0)
  expect(recommendRoute([route(1800, 10), route(2100, 50)], [], now).index).toBe(1)
  expect(recommendRoute([route(1800, 10), route(2101, 50)], [], now).index).toBe(0)
})

test('three points change the recommendation, but a smaller difference leaves lighting decisive', () => {
  const routes = [onStreet(600, 90, 51.44), onStreet(660, 30, 51.45)]
  expect(recommendRoute(routes, [{ ...unsafe, category: 'dark_area' }], now).index).toBe(1)
  expect(recommendRoute(routes, [{ ...unsafe, category: 'other' }], now).index).toBe(0)
  expect(
    recommendRoute(routes, [{ ...unsafe, category: 'other' }], now).avoidedReport,
  ).toBeUndefined()
})

test('a recent unsafe report cannot win over an eligible route with other report categories', () => {
  const routes = [onStreet(600, 90, 51.44), onStreet(660, 30, 51.45)]
  const otherReports = Array.from({ length: 3 }, (_, i) => ({
    ...unsafe,
    id: String(i),
    category: 'dark_area' as const,
    coordinates: [5.47, 51.45] as [number, number],
  }))
  expect(recommendRoute(routes, [unsafe, ...otherReports], now).index).toBe(1)
})

test('when every eligible route passes the report it keeps an available route and a warning', () => {
  const routes = [onStreet(600, 90, 51.44), onStreet(660, 30, 51.4401)]
  const result = recommendRoute(routes, [unsafe], now)
  expect(result.index).toBe(0)
  expect(result.scores[0].recentCount).toBe(1)
  expect(result.avoidedReport).toBeUndefined()
  expect(routes).toHaveLength(2)
})

test('an over-limit alternative is not recommended even when it avoids an unsafe report', () => {
  const result = recommendRoute(
    [onStreet(600, 90, 51.44), onStreet(751, 100, 51.45)],
    [unsafe],
    now,
  )
  expect(result.index).toBe(0)
  expect(result.avoidedReport).toBeUndefined()
})

test('expired reports do not affect a route and an empty answer has no recommendation', () => {
  const routes = [onStreet(600, 90, 51.44), onStreet(660, 30, 51.45)]
  expect(
    recommendRoute(routes, [{ ...unsafe, reportedAt: new Date(+now - 24 * 3_600_000) }], now).index,
  ).toBe(0)
  expect(recommendRoute([], [], now).index).toBe(-1)
})

test('the avoidance reason names an unsafe report before a newer quiet report', () => {
  const routes = [onStreet(600, 90, 51.44), onStreet(660, 30, 51.45)]
  const result = recommendRoute(
    routes,
    [
      { ...unsafe, reportedAt: new Date(+now - 2 * 3_600_000) },
      { ...unsafe, id: 'quiet', category: 'quiet', reportedAt: new Date(+now - 5 * 60_000) },
    ],
    now,
  )
  expect(result.index).toBe(1)
  expect(result.avoidedReport?.id).toBe('unsafe')
})

test('the avoidance reason prefers remaining weight and then the newest report on a tie', () => {
  const routes = [onStreet(600, 90, 51.44), onStreet(660, 30, 51.45)]
  const dark = { ...unsafe, id: 'dark', category: 'dark_area' as const }
  const newerOther = {
    ...unsafe,
    id: 'other',
    category: 'other' as const,
    reportedAt: new Date(+now - 5 * 60_000),
  }
  expect(recommendRoute(routes, [dark, newerOther], now).avoidedReport?.id).toBe('dark')
  const newerDark = { ...dark, id: 'newer-dark', reportedAt: new Date(+now - 30 * 60_000) }
  expect(recommendRoute(routes, [dark, newerDark], now).avoidedReport?.id).toBe('newer-dark')
})
