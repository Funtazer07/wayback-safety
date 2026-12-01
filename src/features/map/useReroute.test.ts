import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { LngLat } from './geometry.ts'
import { useReroute } from './useReroute.ts'
import type { UserPosition } from './useUserPosition.ts'

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }))

vi.mock('../../lib/supabase.ts', () => ({ supabase: { functions: { invoke } } }))

// A straight route from west to east in Eindhoven, about 694 m, planned as 600 seconds.
const route: LngLat[] = [
  [5.47, 51.44],
  [5.48, 51.44],
]
// Back to the old route at the next corner.
const newRoute: LngLat[] = [
  [5.475, 51.441],
  [5.476, 51.441],
  [5.476, 51.44],
  [5.48, 51.44],
]
// Another way along the street to the north, which the app does not offer as a choice.
const otherRoute: LngLat[] = [
  [5.475, 51.441],
  [5.475, 51.443],
  [5.48, 51.443],
  [5.48, 51.44],
]

// One street north of the route, about 110 m away.
function offRoute(): UserPosition {
  return { coordinates: [5.475, 51.441], accuracy: 10 }
}

function onRoute(): UserPosition {
  return { coordinates: [5.475, 51.44], accuracy: 10 }
}

function renderReroute() {
  const onNewRoute = vi.fn()
  const hook = renderHook(
    ({ position }: { position: UserPosition | null }) =>
      useReroute({ route, routeSeconds: 600, position, onNewRoute }),
    { initialProps: { position: onRoute() as UserPosition | null } },
  )
  return { ...hook, onNewRoute }
}

function secondsLater(seconds: number) {
  vi.setSystemTime(new Date(Date.now() + seconds * 1000))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-30T22:00:00'))
  invoke.mockReset()
  invoke.mockResolvedValue({
    data: {
      routes: [
        { coordinates: newRoute, duration: 480 },
        { coordinates: otherRoute, duration: 600 },
      ],
    },
  })
})

afterEach(() => {
  vi.useRealTimers()
})

test('one position off the route is not enough: it may be a GPS jump', () => {
  const { rerender } = renderReroute()

  rerender({ position: offRoute() })
  secondsLater(10)
  rerender({ position: offRoute() })

  expect(invoke).not.toHaveBeenCalled()
})

test('after 20 seconds off the route it switches to the quickest way, sending only where the walker is and where they go', async () => {
  const { rerender, result, onNewRoute } = renderReroute()

  rerender({ position: offRoute() })
  secondsLater(21)
  await act(async () => rerender({ position: offRoute() }))

  expect(invoke).toHaveBeenCalledTimes(1)
  expect(invoke.mock.calls[0][1].body).toEqual({ from: [5.475, 51.441], to: [5.48, 51.44] })
  expect(onNewRoute).toHaveBeenCalledWith(
    expect.objectContaining({ coordinates: newRoute, seconds: 480 }),
  )
  expect(result.current.notice).toMatch(/^You left the planned route/)
  expect(result.current.notice).toMatch(/3 minutes longer than planned/)
})

test('coming back to the route starts the count again', () => {
  const { rerender } = renderReroute()

  rerender({ position: offRoute() })
  secondsLater(10)
  rerender({ position: onRoute() })
  secondsLater(15)
  rerender({ position: offRoute() })

  expect(invoke).not.toHaveBeenCalled()
})

test('when no route comes back it says so and waits a minute before it tries again', async () => {
  invoke.mockResolvedValue({ data: null, error: new Error('The route planner is busy') })
  const { rerender, result } = renderReroute()

  rerender({ position: offRoute() })
  secondsLater(21)
  await act(async () => rerender({ position: offRoute() }))
  expect(result.current.notice).toMatch(/^Could not find a new route/)

  secondsLater(30)
  await act(async () => rerender({ position: offRoute() }))
  expect(invoke).toHaveBeenCalledTimes(1)

  secondsLater(31)
  await act(async () => rerender({ position: offRoute() }))
  expect(invoke).toHaveBeenCalledTimes(2)
})
