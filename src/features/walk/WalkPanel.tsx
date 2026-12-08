import { useState } from 'react'
import CheckInButton from './CheckInButton.tsx'
import { formatClock, isReminderDue, minutesAfterDeadline, timerPhase } from './time.ts'
import type { Walk } from './walk.ts'
import WalkActions from './WalkActions.tsx'
import WalkReminder from './WalkReminder.tsx'
import WalkTimer from './WalkTimer.tsx'
import WatchersLine from './WatchersLine.tsx'

type WalkPanelProps = {
  walk: Walk
  now: Date
  watchers: string[]
  isLocationOff: boolean
  isBusy: boolean
  error: string | null
  onCheckIn: () => void
  onExtend: (minutes: number) => Promise<void>
  onCancel: () => Promise<void>
  onReviewTime: () => void
  /** When the planned route gets the walker home; null when there is no route. */
  arrivesAt?: Date | null
  /**
   * Set once the contacts were told: after an SOS or a missed check-in. `who` is in words ("Mum and
   * Alex"). The timer, extra time and cancel are gone then, because the server only changes the time
   * of a walk nobody has been told about.
   */
  alerted?: { reason: 'sos' | 'missed'; who: string; hasNobody: boolean } | null
}

/**
 * Small, like a navigation app, so the map gets most of the screen. Extra time and Cancel walk are
 * one tap away, and open by themselves in the last 5 minutes, when extra time is needed.
 */
function WalkPanel({
  walk,
  now,
  watchers,
  isLocationOff,
  isBusy,
  error,
  arrivesAt = null,
  alerted = null,
  ...actions
}: WalkPanelProps) {
  const [isOpen, setIsOpen] = useState(false)
  const phase = timerPhase(walk.deadline, now)
  const isReminderShown = isReminderDue(walk.deadline, now)
  const isAlmostUp = phase === 'almost-up'
  const isOnTime = phase === 'on-time'
  // SCRUM-153: a new route can end after the check-in time without the "Running late?" question
  // (that waits for 2 minutes). The panel says so and shows the extra-time buttons.
  const lateBy = minutesAfterDeadline(arrivesAt, walk.deadline)
  const showOptions = isOpen || !isOnTime || lateBy > 0

  if (alerted) {
    const isSos = alerted.reason === 'sos'
    return (
      <section className="walk-panel is-alerted" aria-label="Your walk">
        <div className="walk-panel-heading">
          <p className="walk-alerted-time">
            <span className="walk-small">{isSos ? 'Help asked at' : 'Check-in was due at'}</span>{' '}
            <strong>{formatClock(isSos ? (walk.sosAt ?? now) : walk.deadline)}</strong>
          </p>
          <CheckInButton onCheckIn={actions.onCheckIn} disabled={isBusy} />
        </div>
        <p className="walk-alerted-status" role="status">
          {alerted.hasNobody ? (
            <>
              <strong>Nobody follows this walk, so nobody was told.</strong> Tap I’m home to end the
              walk.
            </>
          ) : (
            <>
              <strong>
                We told {alerted.who} that you {isSos ? 'asked for help' : 'did not check in'}.
              </strong>{' '}
              They can see where you last were. Tap I’m home when you are safe.
            </>
          )}
        </p>
        <p className="walk-panel-text">
          <span>
            <span className="walk-small">Walking to</span>{' '}
            <span className="walk-destination">{walk.destinationLabel}</span>
          </span>
        </p>
        {isLocationOff && (
          <p className="walk-small">Location is off, so the app cannot save where you last were.</p>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    )
  }

  return (
    <section className={`walk-panel is-${phase}`} aria-label="Your walk">
      <div className="walk-panel-heading">
        <WalkTimer startedAt={walk.startedAt} deadline={walk.deadline} now={now} />
        <CheckInButton onCheckIn={actions.onCheckIn} disabled={isBusy} />
      </div>
      <div className="walk-panel-summary">
        <p className="walk-panel-text">
          <span>
            <span className="walk-small">Walking to</span>{' '}
            <span className="walk-destination">{walk.destinationLabel}</span>
          </span>
          <span>
            Check in by <strong>{formatClock(walk.deadline)}</strong>
          </span>
        </p>
        {isOnTime && lateBy === 0 && (
          <button
            type="button"
            className="walk-panel-toggle"
            aria-expanded={isOpen}
            aria-controls="walk-panel-options"
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? 'Fewer options' : 'More options'}
          </button>
        )}
      </div>
      {(watchers.length > 0 || isLocationOff) && (
        <div className="walk-panel-notes">
          <WatchersLine names={watchers} compact />
          {isLocationOff && (
            <p className="walk-small">
              Location is off, so the app cannot save where you last were.
            </p>
          )}
        </div>
      )}
      {lateBy > 0 && !isReminderShown && (
        <p className="walk-late-arrival" role="status">
          <strong>You will arrive about {lateBy} min after your check-in time.</strong> Add time so
          your contacts are not alerted while you are still walking.
        </p>
      )}
      {isAlmostUp && !isReminderShown && lateBy === 0 && (
        <p className="walk-almost" role="status">
          <strong>Your walk is almost over.</strong> You have less than 5 minutes left. Do you need
          more time?
        </p>
      )}
      {isReminderShown && (
        <WalkReminder deadline={walk.deadline} now={now} onReview={actions.onReviewTime} />
      )}
      {error && <p role="alert">{error}</p>}
      {/* Hidden, not removed, so an open "Cancel this walk?" question stays when the panel changes. */}
      <div className="walk-panel-options" id="walk-panel-options" hidden={!showOptions}>
        <WalkActions onExtend={actions.onExtend} onCancel={actions.onCancel} />
      </div>
    </section>
  )
}

export default WalkPanel
