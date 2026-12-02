import { useEffect, useMemo, useRef, useState } from 'react'
import { brokenPlaces, type BrokenLight } from './brokenLights.ts'
import { isInEindhoven, isSameWay, type LngLat } from './geometry.ts'
import { measureRouteLamps, type MeasuredRoute } from './lamps.ts'
import type { PlaceReport } from '../reports/reports.ts'
import { mostLightsFirst, recommendRoute } from './routeChoice.ts'
import { fetchRoutes } from './routes.ts'
import type { UserPosition } from './useUserPosition.ts'

type PlanOptions = {
  keepChoice?: boolean
  thankYou?: string
}

export function usePlanner(position: UserPosition | null, reports: PlaceReport[]) {
  const [chosenStart, setChosenStart] = useState<LngLat | null>(null)
  const [destination, setDestination] = useState<LngLat | null>(null)
  // Shown on the walk screen and to the contacts: "Walking to …".
  const [destinationLabel, setDestinationLabel] = useState('')
  const [routes, setRoutes] = useState<MeasuredRoute[]>([])
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [isChoosing, setIsChoosing] = useState(false)
  const [status, setStatus] = useState('')
  // Planning again after a report does not change this, so the map does not move.
  const [newRoutes, setNewRoutes] = useState<MeasuredRoute[] | null>(null)
  const request = useRef<AbortController | null>(null)
  const waitingLights = useRef<BrokenLight[] | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(interval)
  }, [])
  const recommendation = useMemo(() => recommendRoute(routes, reports, now), [routes, reports, now])
  const recommended = routes[recommendation.index]
  const orderedRoutes = useMemo(
    () =>
      recommended ? [recommended, ...routes.filter((route) => route !== recommended)] : routes,
    [routes, recommended],
  )
  const chosen = routes[selectedIndex ?? recommendation.index]
  const shownIndex = Math.max(0, orderedRoutes.indexOf(chosen))

  const start =
    chosenStart ?? (position && isInEindhoven(position.coordinates) ? position.coordinates : null)

  async function plan(from: LngLat, to: LngLat, lights: BrokenLight[], options: PlanOptions = {}) {
    const { keepChoice = false, thankYou = '' } = options
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const chosenRoute = keepChoice ? chosen : undefined

    if (!keepChoice) {
      setRoutes([])
      setIsChoosing(false)
    }
    setStatus('Finding walking routes…')

    try {
      const found = await fetchRoutes(from, to, controller.signal)
      if (found.length === 0) {
        setStatus('Could not find a walking route to this place. Try a spot on a street.')
        return
      }
      setStatus('Counting the street lights along each route…')
      const places = brokenPlaces(lights)
      const measured = mostLightsFirst(
        await Promise.all(
          found.map((route) => measureRouteLamps(route, places, controller.signal)),
        ),
      )
      if (controller.signal.aborted) return

      setNow(new Date())
      setRoutes(measured)
      setSelectedIndex(
        chosenRoute
          ? Math.max(
              0,
              measured.findIndex((route) => isSameWay(chosenRoute.coordinates, route.coordinates)),
            )
          : null,
      )
      if (!keepChoice) {
        setIsChoosing(true)
        setNewRoutes(measured)
      }
      setStatus(thankYou)
    } catch {
      if (controller.signal.aborted) return
      setStatus('Could not plan a route. Check your connection and try again.')
    }
  }

  function tapPlace(point: LngLat, lights: BrokenLight[]) {
    if (!start) {
      setChosenStart(point)
      return
    }
    setDestination(point)
    setDestinationLabel('Your pin on the map')
    plan(start, point, lights)
  }

  function goTo(point: LngLat, label: string, lights: BrokenLight[]) {
    setDestination(point)
    setDestinationLabel(label)
    if (start) {
      plan(start, point, lights)
      return
    }
    // The hint above already asks for the start.
    waitingLights.current = lights
    setStatus('')
  }

  // A destination searched before the start was known is planned as soon as there is a start:
  // a tap on the map, or the phone's location coming in.
  useEffect(() => {
    const lights = waitingLights.current
    if (!lights || !start || !destination) return
    waitingLights.current = null
    plan(start, destination, lights)
  })

  function replan(lights: BrokenLight[], thankYou: string) {
    if (start && destination) plan(start, destination, lights, { keepChoice: true, thankYou })
    else setStatus(thankYou)
  }

  function selectRoute(index: number) {
    setSelectedIndex(routes.indexOf(orderedRoutes[index]))
    setIsChoosing(false)
  }

  function reset() {
    request.current?.abort()
    waitingLights.current = null
    setChosenStart(null)
    setDestination(null)
    setDestinationLabel('')
    setRoutes([])
    setSelectedIndex(null)
    setIsChoosing(false)
    setStatus('')
  }

  return {
    chosenStart,
    start,
    destination,
    destinationLabel,
    routes: orderedRoutes,
    selectedIndex: shownIndex,
    recommendation: {
      ...recommendation,
      index: recommended ? 0 : -1,
      scores: orderedRoutes.map((route) => recommendation.scores[routes.indexOf(route)]),
    },
    now,
    isChoosing,
    status,
    newRoutes,
    tapPlace,
    goTo,
    replan,
    selectRoute,
    showAllRoutes: () => setIsChoosing(true),
    reset,
  }
}
