import { useState, type ReactNode } from 'react'
import type { LngLat } from '../map/geometry.ts'
import type { Turn } from '../map/turns.ts'
import WalkMap from '../map/WalkMap.tsx'
import AreYouOkScreen from './AreYouOkScreen.tsx'
import CheckInButton from './CheckInButton.tsx'
import HomeSafeScreen from './HomeSafeScreen.tsx'
import { walkPhase } from './grace.ts'
import { formatClock, timerPhase, isReminderDue } from './time.ts'
import { useLocationUpdates } from './useLocationUpdates.ts'
import { useNow } from './useNow.ts'
import { useRefreshDuringGrace } from './useRefreshDuringGrace.ts'
import type { Walk } from './walk.ts'
import { useWalkContactNames } from './useWalkContactNames.ts'
import { useWalkWatchers } from './useWalkWatchers.ts'
import WatchersLine from './WatchersLine.tsx'
import WalkActions from './WalkActions.tsx'
import WalkTimer from './WalkTimer.tsx'
import ArrivedSheet from './ArrivedSheet.tsx'
import RunningLateSheet from './RunningLateSheet.tsx'
import { useWalkPrompts } from './useWalkPrompts.ts'
import { useWalkRoute } from './useWalkRoute.ts'
import WalkReminder from './WalkReminder.tsx'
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
  if (isLate) {
    return (
      <AreYouOkScreen
        walk={walk}
        phase={phase}
        now={now}
        contactNames={contactNames}
        onCheckIn={onCheckIn}
        onExtend={onExtend}
      />
    )
  }

  const isAlmostUp = timerPhase(walk.deadline, now) === 'almost-up'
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

      <section className={`walk-panel is-${timerPhase(walk.deadline, now)}`} aria-label="Your walk">
        <div className="walk-panel-handle" aria-hidden="true" />
        <div className="walk-panel-heading">
          <WalkTimer startedAt={walk.startedAt} deadline={walk.deadline} now={now} />
          <CheckInButton onCheckIn={handleCheckIn} disabled={isBusy} />
        </div>
        <div className="walk-panel-text">
          <p>
            <span className="walk-small">Walking to</span>{' '}
            <span className="walk-destination">{walk.destinationLabel}</span>
          </p>
          <p>
            Check in by <strong>{formatClock(walk.deadline)}</strong>
          </p>
          <WatchersLine names={watchers} compact />
          {isLocationOff && (
            <p className="walk-small">
              Location is off, so the app cannot save where you last were.
            </p>
          )}
        </div>
        {isAlmostUp && !isReminderDue(walk.deadline, now) && (
          <p className="walk-almost" role="status">
            <strong>Your walk is almost over.</strong> You have less than 5 minutes left. Do you
            need more time?
          </p>
        )}
        {isReminderDue(walk.deadline, now) && (
          <WalkReminder
            deadline={walk.deadline}
            now={now}
            onReview={() => setIsReviewingTime(true)}
          />
        )}
        {error && <p role="alert">{error}</p>}
        <WalkActions onExtend={onExtend} onCancel={onCancel} />
      </section>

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
      {!prompts.isArrived &&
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
