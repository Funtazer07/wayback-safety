import { useState } from 'react'
import type { LngLat } from '../map/geometry.ts'
import type { NewRoute } from '../map/useReroute.ts'
import { saveWalkRoute } from '../map/walkRoute.ts'
import { extensionFor } from './progress.ts'
import { formatClock, formatDuration } from './time.ts'
import { shareWalkRoute, type Walk } from './walk.ts'

type Plan = {
  coordinates: LngLat[] | null
  seconds: number | null
  plannedAt: Date
}

/** The route shown during the walk. It changes when the walker leaves it and gets a new one. */
export function useWalkRoute(
  walk: Walk,
  route: LngLat[] | null,
  routeSeconds: number | null,
  routePlannedAt: Date | null,
) {
  const [plan, setPlan] = useState<Plan>(() => ({
    coordinates: route,
    seconds: routeSeconds,
    plannedAt: routePlannedAt ?? walk.startedAt,
  }))
  // Minutes to offer when the new route gets the walker home after the check-in time.
  const [extension, setExtension] = useState<number | null>(null)

  function changeRoute({ coordinates, seconds, extraSeconds }: NewRoute, canAskAboutTime = true) {
    const plannedAt = new Date()
    setPlan({ coordinates, seconds, plannedAt })
    saveWalkRoute(walk.id, coordinates, seconds, plannedAt)
    // So the contacts see the way the walker is coming now. On failure they keep the old route.
    shareWalkRoute(walk.id, coordinates).catch(() => {})
    if (!canAskAboutTime) return
    // Without the old walking time it may not be longer; the usual "Running late?" still works.
    const isLonger = extraSeconds !== null && extraSeconds > 0
    const arrivesAt = new Date(plannedAt.getTime() + seconds * 1000)
    setExtension(isLonger ? extensionFor(arrivesAt, walk.deadline) : null)
  }

  const arrivalLabel = plan.seconds
    ? `Arrival ${formatClock(new Date(plan.plannedAt.getTime() + plan.seconds * 1000))} · ${formatDuration(Math.ceil(plan.seconds / 60))} walk`
    : undefined

  return {
    route: plan.coordinates,
    routeSeconds: plan.seconds,
    arrivalLabel,
    extension,
    changeRoute,
    clearExtension: () => setExtension(null),
  }
}
