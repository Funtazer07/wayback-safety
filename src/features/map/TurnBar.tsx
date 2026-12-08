import TurnIcon from './TurnIcon.tsx'
import { roundedDistance, type Turn, type TurnKind } from './turns.ts'

const actions: Record<TurnKind, string> = {
  left: 'Turn left',
  right: 'Turn right',
  'slight-left': 'Turn slightly left',
  'slight-right': 'Turn slightly right',
  'sharp-left': 'Turn sharply left',
  'sharp-right': 'Turn sharply right',
  'keep-left': 'Keep left',
  'keep-right': 'Keep right',
  straight: 'Go straight on',
  'u-turn': 'Turn around',
  roundabout: 'Take the roundabout',
  arrive: 'You arrive at your destination',
}

const exitNames = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth']

function actionText({ kind, exit }: Turn): string {
  if (kind === 'roundabout' && exit !== undefined) {
    const name = exitNames[exit - 1] ?? `number ${exit}`
    return `At the roundabout, take the ${name} exit`
  }
  return actions[kind]
}

function distanceText(metres: number): string {
  const distance = roundedDistance(metres)
  if (!distance) return 'Now'
  return distance.unit === 'km' ? `In ${distance.value} km` : `In ${distance.value} m`
}

function streetText({ kind, street }: Turn, towards: string): string {
  if (kind === 'arrive') return ''
  if (!street) return towards ? `towards ${towards}` : ''
  return kind === 'straight' ? `along ${street}` : `onto ${street}`
}

type TurnBarProps = {
  turn: Turn
  /** Along the route, from where the walker is now. */
  metres: number
  /** The turn would be for a street the walker is not on, so it is not shown. */
  isOffRoute?: boolean
  /** For a turn onto a path without a name: the next street the route goes onto. */
  towards?: string
}

/** The next turn, at the top of the walk map. */
function TurnBar({ turn, metres, isOffRoute = false, towards = '' }: TurnBarProps) {
  if (isOffRoute) {
    return (
      <section className="turn-bar is-off-route" aria-label="Next turn">
        <p role="status">
          <strong className="turn-bar-action">You are off the route</strong>
          <span className="turn-bar-street">
            Walk back to the route on the map, or keep going and the app finds a new way.
          </span>
        </p>
      </section>
    )
  }

  const street = streetText(turn, towards)
  return (
    <section className="turn-bar" aria-label="Next turn">
      <TurnIcon kind={turn.kind} />
      <div>
        <p className="turn-bar-distance">{distanceText(metres)}</p>
        {/* Only the turn itself is read out when it changes, not every metre of the countdown. */}
        <p role="status">
          <strong className="turn-bar-action">{actionText(turn)}</strong>
          {street && <span className="turn-bar-street"> {street}</span>}
        </p>
      </div>
    </section>
  )
}

export default TurnBar
