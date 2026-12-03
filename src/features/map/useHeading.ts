import { useEffect, useState } from 'react'
import { headingFrom, type OrientationReading } from './heading.ts'

/** Which way the phone faces, in degrees from north, or null when it cannot tell. */
export function useHeading(): number | null {
  const [heading, setHeading] = useState<number | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return
    // Android Chrome only gives north in this event; iPhone gives it in the normal one.
    const eventName =
      'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'

    function onOrientation(event: Event) {
      const reading = event as DeviceOrientationEvent & OrientationReading
      // Equal numbers do not re-render, so the map only redraws when the 5° step changes.
      setHeading(headingFrom(reading, screen.orientation?.angle ?? 0))
    }

    window.addEventListener(eventName, onOrientation)
    return () => window.removeEventListener(eventName, onOrientation)
  }, [])

  return heading
}
