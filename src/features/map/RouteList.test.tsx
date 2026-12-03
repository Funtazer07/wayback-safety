import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { MeasuredRoute } from './lamps.ts'
import RouteList from './RouteList.tsx'

function route(duration: number, darkStretchCount: number): MeasuredRoute {
  return {
    coordinates: [],
    duration,
    length: 1200,
    lampCount: 30,
    brokenCount: 0,
    lampsPerKm: 25,
    longestDark: 80,
    darkStretches: Array.from({ length: darkStretchCount }, () => ({
      length: 80,
      coordinates: [],
    })),
  }
}

test('each route card says how many dark stretches it has', () => {
  render(
    <RouteList
      routes={[route(840, 2), route(660, 1), route(900, 0)]}
      selectedIndex={0}
      onSelect={() => {}}
    />,
  )
  const [first, second, third] = screen.getAllByRole('button')

  expect(first).toHaveTextContent('2 dark stretches')
  expect(second).toHaveTextContent('1 dark stretch')
  expect(third).not.toHaveTextContent('dark stretch')
})

test('route explanations and warnings are separated in the accessible card name', () => {
  render(
    <RouteList
      routes={[route(840, 2)]}
      selectedIndex={0}
      onSelect={() => {}}
      recommendation={{
        index: 0,
        extraSeconds: 120,
        scores: [{ points: 1, recentCount: 1, recentUnsafeCount: 0, reports: [] }],
        avoidedReport: {
          id: 'unsafe',
          category: 'unsafe',
          coordinates: [5.47, 51.44],
          reportedAt: new Date('2026-12-02T21:40:00Z'),
        },
      }}
      now={new Date('2026-12-02T22:00:00Z')}
    />,
  )
  expect(screen.getByRole('button')).toHaveAccessibleName(
    /Better lighting, fast way Avoids a spot reported 20 minutes ago · 2 min longer 1 recent report on this route/,
  )
})
