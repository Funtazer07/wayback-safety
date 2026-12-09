import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { RELOAD_EVERY_MS, useRecentReports } from './useRecentReports.ts'

const input = {
  placeReports: [],
  brokenLights: [],
  userPosition: null,
  route: null,
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

test('reports from others are reloaded every 30 seconds', () => {
  const reload = vi.fn()
  renderHook(() => useRecentReports({ ...input, reload }))
  expect(reload).not.toHaveBeenCalled()

  act(() => vi.advanceTimersByTime(RELOAD_EVERY_MS))
  expect(reload).toHaveBeenCalledTimes(1)

  act(() => vi.advanceTimersByTime(RELOAD_EVERY_MS))
  expect(reload).toHaveBeenCalledTimes(2)
})

test('reports are reloaded at once when the phone is unlocked', () => {
  const reload = vi.fn()
  renderHook(() => useRecentReports({ ...input, reload }))

  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })

  expect(reload).toHaveBeenCalledTimes(1)
})

test('the reload is handed on, so the list can ask for the newest reports when it opens', () => {
  const reload = vi.fn()
  const { result } = renderHook(() => useRecentReports({ ...input, reload }))

  result.current.reload()

  expect(reload).toHaveBeenCalledTimes(1)
})
