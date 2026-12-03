import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { LngLat } from '../map/geometry.ts'
import ReportPlaceSheet from './ReportPlaceSheet.tsx'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))

vi.mock('../../lib/supabase.ts', () => ({ supabase: { rpc } }))

// Stratumseind, as a phone would give it.
const stratumseind: LngLat = [5.479134, 51.438527]

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ error: null })
})

function renderSheet(position: LngLat | null = stratumseind, isLocationOff = false) {
  const onClose = vi.fn()
  const onSend = vi.fn()
  render(
    <ReportPlaceSheet
      position={position}
      isLocationOff={isLocationOff}
      onClose={onClose}
      onSend={onSend}
    />,
  )
  return { onClose, onSend }
}

test('the form offers the four categories', () => {
  renderSheet()

  for (const name of [
    /Broken or flickering light/,
    /Dark or unlit area/,
    /Suspicious or unsafe situation/,
    /Other hazard/,
  ]) {
    expect(screen.getByRole('button', { name })).toBeInTheDocument()
  }
})

test('the two light categories say what causes the darkness, so they are not mixed up', () => {
  renderSheet()

  expect(
    screen.getByRole('button', { name: /There is a lamp here, but it is broken/ }),
  ).toHaveTextContent('Broken light')
  expect(
    screen.getByRole('button', { name: /No lamp is broken, but there are too few lamps/ }),
  ).toHaveTextContent('Dark area')
})

test('choosing a category shows what it means, and points to Dark area for a dark street', () => {
  renderSheet()

  fireEvent.click(screen.getByRole('button', { name: /Broken or flickering light/ }))

  expect(screen.getByText(/There is a lamp here, but it is broken/)).toHaveTextContent(
    /Choose Dark area under More report categories/,
  )
})

test('a report cannot be sent before a category is chosen', () => {
  renderSheet()

  expect(screen.queryByRole('button', { name: 'Send report' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Dark or unlit area/ }))

  expect(screen.getByRole('button', { name: /Dark or unlit area/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.getByRole('button', { name: 'Send report' })).toBeEnabled()
})

test('sending hands over the category and the spot where the user is', () => {
  const { onSend } = renderSheet()

  fireEvent.click(screen.getByRole('button', { name: /Dark or unlit area/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

  // The map rounds and sends it after the undo time; see ReportUndoBanner.test.tsx.
  expect(onSend).toHaveBeenCalledWith({
    category: 'dark_area',
    latitude: 51.438527,
    longitude: 5.479134,
    reason: undefined,
  })
})

test('the form has no free-text note any more', () => {
  renderSheet()

  fireEvent.click(screen.getByRole('button', { name: /Broken or flickering light/ }))

  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})

test('Feels unsafe asks what made the user feel unsafe, and one tap on a reason sends it', () => {
  const { onSend } = renderSheet()

  fireEvent.click(screen.getByRole('button', { name: /Suspicious or unsafe situation/ }))
  expect(screen.getByRole('heading', { name: 'What made you feel unsafe?' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Being followed/ }))

  expect(onSend).toHaveBeenCalledWith(
    expect.objectContaining({ category: 'unsafe', reason: 'being_followed' }),
  )
})

test('an unsafe report can be sent without a reason', () => {
  const { onSend } = renderSheet()

  fireEvent.click(screen.getByRole('button', { name: /Suspicious or unsafe situation/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Send without a reason' }))

  expect(onSend).toHaveBeenCalledWith(
    expect.objectContaining({ category: 'unsafe', reason: undefined }),
  )
})

test('Other hazard offers an unsafe walking path as a reason', () => {
  renderSheet()

  fireEvent.click(screen.getByRole('button', { name: /Other hazard/ }))

  expect(screen.getByRole('button', { name: /Unsafe walking path/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Being followed/ })).not.toBeInTheDocument()
})

test('Back to categories returns to the categories without sending', () => {
  renderSheet()

  fireEvent.click(screen.getByRole('button', { name: /Suspicious or unsafe situation/ }))
  fireEvent.click(screen.getByRole('button', { name: /Back to categories/ }))

  expect(screen.getByRole('heading', { name: 'Report this spot' })).toBeInTheDocument()
})

test('without a location the reasons wait, and say to turn location on', () => {
  renderSheet(null, true)

  fireEvent.click(screen.getByRole('button', { name: /Suspicious or unsafe situation/ }))

  expect(screen.getByText('Turn on location to report the spot where you are.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Harassment/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Send without a reason' })).toBeDisabled()
})

test('without a location the report waits, and says to turn location on', () => {
  renderSheet(null, true)

  fireEvent.click(screen.getByRole('button', { name: /Broken or flickering light/ }))

  expect(screen.getByText('Turn on location to report the spot where you are.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send report' })).toBeDisabled()
})

test('Cancel closes the form without sending anything', () => {
  const { onClose, onSend } = renderSheet()

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(onClose).toHaveBeenCalledOnce()
  expect(onSend).not.toHaveBeenCalled()
})

test('Quiet becomes available only when the server supports that separate category', async () => {
  rpc.mockImplementation(async (name: string) =>
    name === 'quiet_reporting_available'
      ? { data: true, error: null }
      : { data: 'report-quiet', error: null },
  )
  const { onSend } = renderSheet()
  const quiet = screen.getByRole('button', { name: /Quiet \/ empty/ })
  await act(async () => {})
  expect(quiet).toBeEnabled()
  fireEvent.click(quiet)
  fireEvent.click(screen.getByRole('button', { name: 'Send report' }))
  expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ category: 'quiet' }))
})
