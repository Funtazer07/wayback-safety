import { useState } from 'react'
import CheckInButton from './CheckInButton.tsx'
import { formatClock, isReminderDue, timerPhase } from './time.ts'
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
  ...actions
}: WalkPanelProps) {
  const [isOpen, setIsOpen] = useState(false)
  const phase = timerPhase(walk.deadline, now)
  const isReminderShown = isReminderDue(walk.deadline, now)
  const isAlmostUp = phase === 'almost-up'
  const isOnTime = phase === 'on-time'
  const showOptions = isOpen || !isOnTime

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
        {isOnTime && (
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
      {isAlmostUp && !isReminderShown && (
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
