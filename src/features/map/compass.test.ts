import { afterEach, expect, test, vi } from 'vitest'
import { askCompassPermission, compassNeedsPermission } from './compass.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('an iPhone needs permission for the compass, and a yes turns it on', async () => {
  const requestPermission = vi.fn().mockResolvedValue('granted')
  vi.stubGlobal('DeviceOrientationEvent', { requestPermission })

  expect(compassNeedsPermission()).toBe(true)
  expect(await askCompassPermission()).toBe(true)
  expect(requestPermission).toHaveBeenCalledOnce()
})

test('a no, or an error, leaves the compass off without breaking anything', async () => {
  vi.stubGlobal('DeviceOrientationEvent', {
    requestPermission: vi.fn().mockResolvedValue('denied'),
  })
  expect(await askCompassPermission()).toBe(false)

  vi.stubGlobal('DeviceOrientationEvent', {
    requestPermission: vi.fn().mockRejectedValue(new Error('not from a tap')),
  })
  expect(await askCompassPermission()).toBe(false)
})

test('a phone that does not ask is never bothered', async () => {
  vi.stubGlobal('DeviceOrientationEvent', class {})

  expect(compassNeedsPermission()).toBe(false)
  expect(await askCompassPermission()).toBe(true)
})
