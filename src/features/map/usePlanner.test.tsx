import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { PlaceReport } from '../reports/reports.ts'
import type { MeasuredRoute } from './lamps.ts'
import { usePlanner } from './usePlanner.ts'

const services = vi.hoisted(() => ({ fetchRoutes: vi.fn(), measureRouteLamps: vi.fn() }))
vi.mock('./routes.ts', () => ({ fetchRoutes: services.fetchRoutes }))
vi.mock('./lamps.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lamps.ts')>()),
  measureRouteLamps: services.measureRouteLamps,
}))

function route(longitude: number, duration: number, lampsPerKm: number): MeasuredRoute {
  return {
    coordinates: [
      [longitude, 51.4385],
      [longitude, 51.4433],
    ],
    duration,
    length: 1000,
    lampCount: lampsPerKm,
    lampsPerKm,
    brokenCount: 0,
    longestDark: 90,
    darkStretches: [],
  }
}
const bestLit = route(5.4791, 660, 90)
const alternative = route(5.4813, 780, 30)
const report: PlaceReport = {
  id: 'unsafe',
  category: 'unsafe',
  coordinates: [5.4791, 51.4408],
  reportedAt: new Date('2026-12-02T21:40:00Z'),
}
const shown = (planner: ReturnType<typeof usePlanner>) => planner.routes[planner.selectedIndex]

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-02T22:00:00Z'))
  services.fetchRoutes.mockReset().mockResolvedValue([bestLit, alternative])
  services.measureRouteLamps.mockReset().mockImplementation(async (route) => route)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

test('a broken-light replan does not turn an automatic suggestion into a manual selection', async () => {
  const { result, rerender } = renderHook(({ reports }) => usePlanner(null, reports), {
    initialProps: { reports: [] as PlaceReport[] },
  })
  act(() => result.current.tapPlace([5.4791, 51.4385], []))
  await act(async () => result.current.goTo([5.4797, 51.4433], 'Home', []))
  expect(shown(result.current)).toBe(bestLit)
  await act(async () => result.current.replan([], 'The light was reported.'))
  rerender({ reports: [report] })
  expect(shown(result.current)).toBe(alternative)
  expect(result.current.selectedIndex).toBe(0)
})

test('a manually selected route stays selected after replanning and a new unsafe report', async () => {
  const { result, rerender } = renderHook(({ reports }) => usePlanner(null, reports), {
    initialProps: { reports: [] as PlaceReport[] },
  })
  act(() => result.current.tapPlace([5.4791, 51.4385], []))
  await act(async () => result.current.goTo([5.4797, 51.4433], 'Home', []))
  act(() => result.current.selectRoute(0))
  await act(async () => result.current.replan([], 'The light was reported.'))
  rerender({ reports: [report] })
  expect(shown(result.current)).toBe(bestLit)
  expect(result.current.routes[0]).toBe(alternative)
  expect(result.current.selectedIndex).toBe(1)
})

test('a vanished manual choice falls back to the recommendation rather than the most-lit route', async () => {
  const oldChoice = route(5.49, 720, 20)
  services.fetchRoutes.mockResolvedValueOnce([bestLit, alternative, oldChoice])
  const { result } = renderHook(() => usePlanner(null, [report]))
  act(() => result.current.tapPlace([5.4791, 51.4385], []))
  await act(async () => result.current.goTo([5.4797, 51.4433], 'Home', []))
  act(() => result.current.selectRoute(result.current.routes.indexOf(oldChoice)))
  expect(shown(result.current)).toBe(oldChoice)
  await act(async () => result.current.replan([], 'The light was reported.'))
  expect(shown(result.current)).toBe(alternative)
  expect(result.current.routes).not.toContain(oldChoice)
  expect(result.current.selectedIndex).toBe(0)
})
