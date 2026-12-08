import { renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { LngLat } from './geometry.ts'
import type { Turn } from './turns.ts'
import { useNextTurn } from './useNextTurn.ts'

// Up one street and back down the next one, 40 m apart.
const loop: LngLat[] = [
  [5.4791, 51.4385],
  [5.4791, 51.4412],
  [5.47968, 51.4412],
  [5.47968, 51.4385],
]
const turns: Turn[] = [
  { kind: 'right', street: 'Kruisstraat', at: 1 },
  { kind: 'right', street: 'Edisonstraat', at: 2 },
  { kind: 'arrive', street: '', at: 3 },
]
const at = (coordinates: LngLat) => ({ coordinates, accuracy: 10 })

test('walking the whole loop, the bar never jumps back to a turn already made', () => {
  const { result, rerender } = renderHook(({ position }) => useNextTurn(loop, turns, position), {
    initialProps: { position: at([5.4791, 51.439]) },
  })
  expect(result.current.upcoming?.turn.street).toBe('Kruisstraat')

  for (const spot of [
    [5.4791, 51.4405],
    [5.4794, 51.4412],
    [5.47968, 51.4408],
    [5.47968, 51.44],
  ] satisfies LngLat[]) {
    rerender({ position: at(spot) })
  }
  // On the way down, but GPS puts the walker nearer the street they walked up.
  rerender({ position: at([5.479316, 51.4394]) })

  expect(result.current.upcoming?.turn.kind).toBe('arrive')
  expect(result.current.isOffRoute).toBe(false)
})

test('far from the route, the bar knows the walker is off it', () => {
  const { result } = renderHook(() => useNextTurn(loop, turns, at([5.484, 51.4395])))

  expect(result.current.isOffRoute).toBe(true)
})
