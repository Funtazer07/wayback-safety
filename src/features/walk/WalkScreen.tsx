import { useState, type ReactNode } from 'react'
import type { LngLat } from '../map/geometry.ts'
import type { Turn } from '../map/turns.ts'
import WalkMap from '../map/WalkMap.tsx'
import AreYouOkScreen from './AreYouOkScreen.tsx'
import HomeSafeScreen from './HomeSafeScreen.tsx'
import { namesInWords, walkPhase } from './grace.ts'
import { useLocationUpdates } from './useLocationUpdates.ts'
import { useNow } from './useNow.ts'
import { useRefreshDuringGrace } from './useRefreshDuringGrace.ts'
import type { Walk } from './walk.ts'
import { useWalkContactNames } from './useWalkContactNames.ts'
import { useWalkWatchers } from './useWalkWatchers.ts'
import WalkPanel from './WalkPanel.tsx'
import ArrivedSheet from './ArrivedSheet.tsx'
import RunningLateSheet from './RunningLateSheet.tsx'
import { useWalkPrompts } from './useWalkPrompts.ts'
import { useWalkRoute } from './useWalkRoute.ts'
import './walk.css'

type WalkScreenProps = {
  sosControl?: ReactNode
  walk: Walk
  route?: LngLat[] | null
  routeSeconds?: number | null
  /** When the saved route was planned, if it was not at the start of the walk. */
  routePlannedAt?: Date | null
  routeTurns?: Turn[]
  onCheckIn: () => Promise<void>
  onExtend?: (minutes: number) => Promise<void>
  onCancel?: () => Promise<void>
  onRefresh?: () => Promise<void>
  onDone: () => void
}

const doNothing = async () => {}

function WalkScreen({
  walk,
  sosControl,
  route = null,
  routeSeconds = null,
  routePlannedAt = null,
  routeTurns = [],
  onCheckIn,
  onExtend = doNothing,
  onCancel = doNothing,
  onRefresh = doNothing,
  onDone,
}: WalkScreenProps) {
  const [isReviewingTime, setIsReviewingTime] = useState(() => {
    // Set when the walker tapped the reminder push.
    return new URLSearchParams(window.location.search).get('reminder') === walk.id
  })
  const now = useNow()
  const phase = walkPhase(walk, now)
  const isLate = phase === 'grace' || phase === 'overdue'
  // Once the contacts were told (after an SOS or a missed check-in, both 'overdue' on the server,
  // 0027_sos.sql) the walker may still be on the way, so the map, the route and "I'm home" stay.
  // Only the grace period, when nobody has been told yet, gets the full "Are you okay?" screen.
  const isAlerted = phase === 'overdue'
  useRefreshDuringGrace(phase === 'grace', onRefresh)
  const contactNames = useWalkContactNames(isLate ? walk.id : null)
  const hasCheckedIn = walk.status === 'safe'
  const { isLocationOff, fixes } = useLocationUpdates(hasCheckedIn ? null : walk.id)
  const plan = useWalkRoute(walk, route, routeSeconds, routePlannedAt, routeTurns)
  const prompts = useWalkPrompts({
    walk,
    route: plan.route,
    routeSeconds: plan.routeSeconds,
    fixes,
    now,
  })
  const watchers = useWalkWatchers(hasCheckedIn ? null : walk.id)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCheckIn() {
    setError(null)
    setIsBusy(true)
    try {
      await onCheckIn()
    } catch {
      setError('Could not check you in. Check your connection and try again.')
    }
    setIsBusy(false)
  }

  // The server's time, so it matches what the contacts were told.
  if (hasCheckedIn) {
    return <HomeSafeScreen walkId={walk.id} endedAt={walk.checkedInAt ?? now} onDone={onDone} />
  }

  // The location keeps being sent here: this is when it matters most.
  if (phase === 'grace') {
    return (
      <AreYouOkScreen
        walk={walk}
        phase="grace"
        now={now}
        contactNames={contactNames}
        onCheckIn={onCheckIn}
        onExtend={onExtend}
      />
    )
  }

  const isSheetOpen =
    prompts.isArrived || plan.extension !== null || prompts.suggestion !== null || isReviewingTime

  // A navigation screen: the map takes most of the phone, the panel under it keeps only what is
  // needed while walking. Reporting is the red button on the map (SCRUM-96).
  return (
    <main className="walk-live">
      <WalkMap
        sosControl={sosControl}
        route={plan.route}
        routeSeconds={plan.routeSeconds}
        turns={plan.turns}
        arrivalLabel={plan.arrivalLabel}
        // A sheet that is already open keeps its question, so a tap never confirms another amount.
        onNewRoute={(newRoute) => plan.changeRoute(newRoute, !isSheetOpen)}
      />

      <WalkPanel
        walk={walk}
        now={now}
        watchers={watchers}
        isLocationOff={isLocationOff}
        isBusy={isBusy}
        error={error}
        onCheckIn={handleCheckIn}
        onExtend={onExtend}
        onCancel={onCancel}
        onReviewTime={() => setIsReviewingTime(true)}
        arrivesAt={plan.arrivesAt}
        alerted={
          isAlerted
            ? {
                reason: walk.sosAt ? 'sos' : 'missed',
                who: contactNames?.length ? namesInWords(contactNames) : 'your contacts',
                hasNobody: contactNames !== null && contactNames.length === 0,
              }
            : null
        }
      />

      {prompts.isArrived && (
        <ArrivedSheet
          isBusy={isBusy}
          onHome={handleCheckIn}
          onNotYet={() => {
            plan.clearExtension()
            prompts.dismissArrival()
          }}
        />
      )}
      {/* Once the contacts were told the server no longer changes the time, so nobody asks about it. */}
      {!isAlerted &&
        !prompts.isArrived &&
        (plan.extension !== null || prompts.suggestion !== null || isReviewingTime) && (
          <RunningLateSheet
            title={plan.extension !== null ? 'Your new route takes longer' : undefined}
            suggestion={plan.extension ?? prompts.suggestion ?? 10}
            deadline={walk.deadline}
            onExtend={onExtend}
            onDismiss={() => {
              // "Keep my time" for a new route leaves the usual "Running late?" free to come later.
              if (plan.extension === null || prompts.suggestion !== null) prompts.dismissLate()
              plan.clearExtension()
              setIsReviewingTime(false)
              const url = new URL(window.location.href)
              url.searchParams.delete('reminder')
              window.history.replaceState(null, '', url)
            }}
          />
        )}
    </main>
  )
}

export default WalkScreen
