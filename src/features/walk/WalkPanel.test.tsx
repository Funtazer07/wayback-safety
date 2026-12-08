import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Walk } from './walk.ts'
import WalkPanel from './WalkPanel.tsx'

const deadline = new Date('2026-10-06T22:20:00')

function walkUntil(end: Date): Walk {
  return {
    id: 'walk-1',
    destinationLabel: 'Home',
    startedAt: new Date('2026-10-06T22:00:00'),
    deadline: end,
    status: 'active',
  }
}

function renderPanel(now: string, walk = walkUntil(deadline)) {
  const props = {
    watchers: [],
    isLocationOff: false,
    isBusy: false,
    error: null,
    onCheckIn: vi.fn(),
    onExtend: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn().mockResolvedValue(undefined),
    onReviewTime: vi.fn(),
  }
  const view = render(<WalkPanel walk={walk} now={new Date(now)} {...props} />)
  return {
    rerenderAt: (later: string, laterWalk: Walk) =>
      view.rerender(<WalkPanel walk={laterWalk} now={new Date(later)} {...props} />),
  }
}

test('with time to spare, extra time and cancel wait behind More options', () => {
  renderPanel('2026-10-06T22:05:00')

  const toggle = screen.getByRole('button', { name: 'More options' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(document.getElementById(toggle.getAttribute('aria-controls')!)).not.toBeNull()
  expect(screen.queryByRole('button', { name: 'Add 5 minutes' })).not.toBeInTheDocument()
})

test('in the last 5 minutes extra time opens by itself', () => {
  renderPanel('2026-10-06T22:16:00')

  expect(screen.getByRole('button', { name: 'Add 5 minutes' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'More options' })).not.toBeInTheDocument()
})

test('extra time stays open once the time is up', () => {
  renderPanel('2026-10-06T22:20:00')

  expect(screen.getByRole('button', { name: 'Add 5 minutes' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Cancel walk' })).toBeInTheDocument()
})

test('an open "Cancel this walk?" question stays when the options close', () => {
  const { rerenderAt } = renderPanel('2026-10-06T22:16:00')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel walk' }))

  // More time was added, so the panel goes back to its small form.
  rerenderAt('2026-10-06T22:16:01', walkUntil(new Date('2026-10-06T22:40:00')))

  expect(screen.queryByRole('button', { name: 'Add 5 minutes' })).not.toBeInTheDocument()
  expect(screen.getByRole('dialog', { name: 'Cancel this walk?' })).toBeInTheDocument()
})
