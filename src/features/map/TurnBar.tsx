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

function distanceText(metres: number): string {
  const distance = roundedDistance(metres)
  if (!distance) return 'Now'
  return distance.unit === 'km' ? `In ${distance.value} km` : `In ${distance.value} m`
}

function streetText({ kind, street }: Turn): string {
  if (!street || kind === 'arrive') return ''
  return kind === 'straight' ? `along ${street}` : `onto ${street}`
}

type TurnBarProps = {
  turn: Turn
  /** Along the route, from where the walker is now. */
  metres: number
}

/** The next turn, at the top of the walk map. */
function TurnBar({ turn, metres }: TurnBarProps) {
  const street = streetText(turn)
  return (
    <section className="turn-bar" aria-label="Next turn">
      <TurnIcon kind={turn.kind} />
      <div>
        <p className="turn-bar-distance">{distanceText(metres)}</p>
        {/* Only the turn itself is read out when it changes, not every metre of the countdown. */}
        <p role="status">
          <strong className="turn-bar-action">{actions[turn.kind]}</strong>
          {street && <span className="turn-bar-street"> {street}</span>}
        </p>
      </div>
    </section>
  )
}

export default TurnBar
