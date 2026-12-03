import { useEffect, useRef, useState } from 'react'
import { distanceInMetres, type LngLat } from './geometry.ts'
import { arrowDirection, MIN_STEP_METRES } from './heading.ts'
import { useHeading } from './useHeading.ts'
import type { UserPosition } from './useUserPosition.ts'

type Step = { from: LngLat; to: LngLat }

/**
 * Where the you-are-here arrow points, without asking the user anything: the compass where the
 * phone shares it freely (Android), else the direction the walker moves in, else along the route.
 */
export function useArrowDirection(
  position: UserPosition | null,
  route: LngLat[] | null,
): { direction: number | null; hasCompass: boolean } {
  const compass = useHeading()
  const [lastStep, setLastStep] = useState<Step | null>(null)
  const stepStart = useRef<LngLat | null>(null)

  useEffect(() => {
    if (!position) return
    const here = position.coordinates
    if (!stepStart.current) {
      stepStart.current = here
      return
    }
    if (distanceInMetres(stepStart.current, here) >= MIN_STEP_METRES) {
      setLastStep({ from: stepStart.current, to: here })
      stepStart.current = here
    }
  }, [position])

  const hasCompass = compass !== null
  if (!position) return { direction: null, hasCompass }
  return {
    direction: arrowDirection({
      compass,
      gpsHeading: position.heading ?? null,
      lastStep,
      position: position.coordinates,
      route,
    }),
    hasCompass,
  }
}
