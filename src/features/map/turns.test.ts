import { expect, test } from 'vitest'
import { distanceInMetres, type LngLat } from './geometry.ts'
import { nextTurn, readTurns, roundedDistance, type Turn } from './turns.ts'

// North along one street, then east: about 220 m, then 140 m.
const route: LngLat[] = [
  [5.4791, 51.4385],
  [5.4791, 51.4395],
  [5.4791, 51.4405],
  [5.4811, 51.4405],
]
const turns: Turn[] = [
  { kind: 'right', street: 'Willemstraat', at: 2 },
  { kind: 'arrive', street: '', at: 3 },
]
const toTurn = distanceInMetres(route[0], route[2])

test('before the walk starts, the first turn is counted from the start of the route', () => {
  const upcoming = nextTurn(route, turns, null)

  expect(upcoming?.turn.street).toBe('Willemstraat')
  expect(upcoming?.metres).toBe(Math.round(toTurn))
})

test('the distance counts down as the walker comes closer', () => {
  const upcoming = nextTurn(route, turns, [5.4791, 51.4398])

  expect(upcoming?.turn.kind).toBe('right')
  expect(upcoming?.metres).toBeGreaterThan(70)
  expect(upcoming?.metres).toBeLessThan(80)
})

test('once the walker is past a turn, the bar shows the one after it', () => {
  const upcoming = nextTurn(route, turns, [5.4796, 51.4405])

  expect(upcoming?.turn.kind).toBe('arrive')
})

test('a turn stays on screen while the walker is just at it', () => {
  expect(nextTurn(route, turns, route[2])?.turn.kind).toBe('right')
})

test('without turns there is nothing to show', () => {
  expect(nextTurn(route, [], route[0])).toBeNull()
})

test('the distance is rounded more the further away the turn is', () => {
  expect(roundedDistance(12)).toBeNull()
  expect(roundedDistance(43)).toEqual({ value: 40, unit: 'm' })
  expect(roundedDistance(330)).toEqual({ value: 350, unit: 'm' })
  expect(roundedDistance(980)).toEqual({ value: 1, unit: 'km' })
  expect(roundedDistance(1260)).toEqual({ value: 1.3, unit: 'km' })
})

test('saved turns that do not fit the route are left out', () => {
  expect(
    readTurns(
      [
        { kind: 'left', street: 'Vestdijk', at: 1 },
        { kind: 'left', street: 'Vestdijk', at: 4 },
        { kind: 'fly', street: 'Vestdijk', at: 1 },
        null,
      ],
      4,
    ),
  ).toEqual([{ kind: 'left', street: 'Vestdijk', at: 1 }])
  expect(readTurns('nonsense', 4)).toEqual([])
})
