import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import CompassButton from './CompassButton.tsx'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('one tap asks the iPhone for the compass', async () => {
  const requestPermission = vi.fn().mockResolvedValue('granted')
  vi.stubGlobal('DeviceOrientationEvent', { requestPermission })
  const onDeclined = vi.fn()
  render(<CompassButton onDeclined={onDeclined} />)

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Show my direction' })))

  expect(requestPermission).toHaveBeenCalledOnce()
  expect(onDeclined).not.toHaveBeenCalled()
})

test('after a no the button can go away for the rest of the walk', async () => {
  vi.stubGlobal('DeviceOrientationEvent', {
    requestPermission: vi.fn().mockResolvedValue('denied'),
  })
  const onDeclined = vi.fn()
  render(<CompassButton onDeclined={onDeclined} />)

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Show my direction' })))

  expect(onDeclined).toHaveBeenCalledOnce()
})
