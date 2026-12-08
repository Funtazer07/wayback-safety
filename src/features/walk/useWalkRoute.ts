import { useState } from 'react'
import type { LngLat } from '../map/geometry.ts'
import type { Turn } from '../map/turns.ts'
import type { NewRoute } from '../map/useReroute.ts'
import { saveWalkRoute } from '../map/walkRoute.ts'
import { extensionFor } from './progress.ts'
import { formatClock, formatDuration } from './time.ts'
import { shareWalkRoute, type Walk } from './walk.ts'

type Plan = {
  coordinates: LngLat[] | null
  seconds: number | null
  plannedAt: Date
  turns: Turn[]
}

/** The route shown during the walk. It changes when the walker leaves it and gets a new one. */
export function useWalkRoute(
  walk: Walk,
  route: LngLat[] | null,
  routeSeconds: number | null,
  routePlannedAt: Date | null,
  routeTurns: Turn[] = [],
) {
  const [plan, setPlan] = useState<Plan>(() => ({
    coordinates: route,
    seconds: routeSeconds,
    plannedAt: routePlannedAt ?? walk.startedAt,
    turns: routeTurns,
  }))
  // Minutes to offer when the new route gets the walker home after the check-in time.
  const [extension, setExtension] = useState<number | null>(null)

  function changeRoute(
    { coordinates, seconds, turns, extraSeconds }: NewRoute,
    canAskAboutTime = true,
  ) {
    const plannedAt = new Date()
    setPlan({ coordinates, seconds, plannedAt, turns })
    saveWalkRoute(walk.id, { coordinates, seconds, plannedAt, turns })
    // So the contacts see the way the walker is coming now. On failure they keep the old route.
    shareWalkRoute(walk.id, coordinates).catch(() => {})
    if (!canAskAboutTime) return
    // Without the old walking time it may not be longer; the usual "Running late?" still works.
    const isLonger = extraSeconds !== null && extraSeconds > 0
    const arrivesAt = new Date(plannedAt.getTime() + seconds * 1000)
    setExtension(isLonger ? extensionFor(arrivesAt, walk.deadline) : null)
  }

  const arrivesAt = plan.seconds ? new Date(plan.plannedAt.getTime() + plan.seconds * 1000) : null
  const arrivalLabel = arrivesAt
    ? `Arrival ${formatClock(arrivesAt)} · ${formatDuration(Math.ceil((plan.seconds ?? 0) / 60))} walk`
    : undefined

  return {
    route: plan.coordinates,
    routeSeconds: plan.seconds,
    turns: plan.turns,
    arrivalLabel,
    arrivesAt,
    extension,
    changeRoute,
    clearExtension: () => setExtension(null),
  }
}
