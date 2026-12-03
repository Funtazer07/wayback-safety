import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { NewPlaceReport } from './reports.ts'
import ReportUndoBanner from './ReportUndoBanner.tsx'
import { usePendingReport } from './usePendingReport.ts'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))

vi.mock('../../lib/supabase.ts', () => ({ supabase: { rpc } }))

// Stratumseind, as a phone would give it.
const followed: NewPlaceReport = {
  category: 'unsafe',
  latitude: 51.438527,
  longitude: 5.479134,
  reason: 'being_followed',
}

const darkStreet: NewPlaceReport = { category: 'dark_area', latitude: 51.4401, longitude: 5.4777 }

beforeEach(() => {
  vi.useFakeTimers()
  rpc.mockReset().mockResolvedValue({ error: null })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function Harness({ onSent }: { onSent: () => void }) {
  const pending = usePendingReport(onSent)
  return (
    <>
      <button type="button" onClick={() => pending.start(followed)}>
        Report
      </button>
      <button type="button" onClick={() => pending.start(darkStreet)}>
        Report dark street
      </button>
      <ReportUndoBanner pending={pending} />
    </>
  )
}

function reportNow() {
  const onSent = vi.fn()
  const view = render(<Harness onSent={onSent} />)
  fireEvent.click(screen.getByRole('button', { name: 'Report' }))
  return { onSent, ...view }
}

test('right after a report the banner shows the category, the reason and Undo', () => {
  reportNow()

  expect(screen.getByRole('status')).toHaveTextContent('Unsafe report added')
  expect(screen.getByRole('status')).toHaveTextContent('Being followed')
  expect(screen.getByRole('button', { name: 'Undo report' })).toBeInTheDocument()
  expect(rpc).not.toHaveBeenCalled()
})

test('the report is sent after 2 seconds, and the banner goes away', async () => {
  const { onSent } = reportNow()

  await act(async () => vi.advanceTimersByTime(2000))

  expect(rpc).toHaveBeenCalledWith('report_place', {
    category: 'unsafe',
    lat: 51.439,
    lng: 5.479,
    reason: 'being_followed',
  })
  expect(onSent).toHaveBeenCalledOnce()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('Undo within 2 seconds means the report is never sent', async () => {
  const { onSent } = reportNow()

  fireEvent.click(screen.getByRole('button', { name: 'Undo report' }))
  await act(async () => vi.advanceTimersByTime(5000))

  expect(rpc).not.toHaveBeenCalled()
  expect(onSent).not.toHaveBeenCalled()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('a report that fails to send says so and can be sent again', async () => {
  rpc.mockResolvedValueOnce({ error: new Error('network') })
  const { onSent } = reportNow()

  await act(async () => vi.advanceTimersByTime(2000))
  expect(screen.getByRole('alert')).toHaveTextContent('Could not send your report.')

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })))
  expect(rpc).toHaveBeenCalledTimes(2)
  expect(onSent).toHaveBeenCalledOnce()
})

test('Try again says it is sending and cannot send the report twice', async () => {
  rpc.mockResolvedValueOnce({ error: new Error('network') })
  let answer: (value: { error: null }) => void = () => {}
  rpc.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
  reportNow()
  await act(async () => vi.advanceTimersByTime(2000))

  const tryAgain = screen.getByRole('button', { name: 'Try again' })
  fireEvent.click(tryAgain)
  fireEvent.click(tryAgain)

  expect(screen.getByRole('status')).toHaveTextContent('Sending…')
  expect(rpc).toHaveBeenCalledTimes(2)
  await act(async () => answer({ error: null }))
})

test('a second report within 2 seconds sends the first one at once instead of losing it', async () => {
  reportNow()

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Report dark street' })))

  expect(rpc).toHaveBeenCalledWith('report_place', expect.objectContaining({ category: 'unsafe' }))
  expect(rpc).not.toHaveBeenCalledWith(
    'report_place',
    expect.objectContaining({ category: 'dark_area' }),
  )
  expect(screen.getByRole('status')).toHaveTextContent('Dark area report added')

  await act(async () => vi.advanceTimersByTime(2000))
  expect(rpc).toHaveBeenCalledWith(
    'report_place',
    expect.objectContaining({ category: 'dark_area' }),
  )
})

test('closing or hiding the app during the undo time still sends the report', async () => {
  reportNow()

  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))

  expect(rpc).toHaveBeenCalledWith('report_place', expect.objectContaining({ category: 'unsafe' }))
})

test('the banner says the report is anonymous while it can be undone', () => {
  reportNow()

  expect(screen.getByText('Anonymous · one approximate location')).toBeInTheDocument()
})

test('leaving the map during the undo time still sends the report', () => {
  const { unmount } = reportNow()

  unmount()

  expect(rpc).toHaveBeenCalledWith('report_place', expect.objectContaining({ category: 'unsafe' }))
})
