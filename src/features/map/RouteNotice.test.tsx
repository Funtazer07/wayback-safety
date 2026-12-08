import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import RouteNotice, { NOTICE_SECONDS } from './RouteNotice.tsx'

const text =
  'You left the planned route, so here is the quickest way from where you are. ' +
  'It takes 1 minute longer than planned.'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

test('a new route starts as one short line that closes by itself', () => {
  const onClose = vi.fn()
  render(<RouteNotice text={text} summary="New route · 1 min longer" onClose={onClose} />)

  expect(screen.getByRole('status')).toHaveTextContent(/^New route · 1 min longer$/)
  act(() => vi.advanceTimersByTime(NOTICE_SECONDS * 1000))
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('a new onClose on every render does not restart the timer', () => {
  const view = render(<RouteNotice text={text} summary="New route" onClose={() => {}} />)
  const onClose = vi.fn()

  for (let second = 0; second < NOTICE_SECONDS; second++) {
    view.rerender(<RouteNotice text={text} summary="New route" onClose={() => onClose()} />)
    act(() => vi.advanceTimersByTime(1000))
  }

  expect(onClose).toHaveBeenCalledTimes(1)
})

test('"Why?" shows the full reason and keeps it open', () => {
  const onClose = vi.fn()
  render(<RouteNotice text={text} summary="New route · 1 min longer" onClose={onClose} />)

  fireEvent.click(screen.getByRole('button', { name: 'Why?' }))
  act(() => vi.advanceTimersByTime(NOTICE_SECONDS * 2000))

  expect(screen.getByRole('status')).toHaveTextContent(text)
  expect(onClose).not.toHaveBeenCalled()
})

test('without a short line the full text stays until it is closed', () => {
  const onClose = vi.fn()
  render(<RouteNotice text="Could not find a new route." onClose={onClose} />)

  act(() => vi.advanceTimersByTime(NOTICE_SECONDS * 2000))
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: 'Why?' })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(onClose).toHaveBeenCalledTimes(1)
})
