// iPhone only shares its compass with a website after the user tapped and said yes. Android and
// laptops never ask.
type OrientationEventWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

function orientationEvent(): OrientationEventWithPermission | null {
  return typeof DeviceOrientationEvent === 'undefined'
    ? null
    : (DeviceOrientationEvent as OrientationEventWithPermission)
}

/** True on a phone that asks before it shares which way it faces (iPhone). */
export function compassNeedsPermission(): boolean {
  return typeof orientationEvent()?.requestPermission === 'function'
}

/**
 * Must run straight from a tap, or iPhone refuses without asking. A "no" is not an error: the map
 * then follows the walking direction, as before.
 */
export async function askCompassPermission(): Promise<boolean> {
  const event = orientationEvent()
  if (typeof event?.requestPermission !== 'function') return true
  try {
    return (await event.requestPermission()) === 'granted'
  } catch {
    return false
  }
}
