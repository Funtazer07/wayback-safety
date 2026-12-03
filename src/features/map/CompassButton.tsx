import { useState } from 'react'
import { askCompassPermission } from './compass.ts'

type CompassButtonProps = {
  /** Called after a "no", so the button can stay away for the rest of the walk. */
  onDeclined: () => void
}

/** Only on iPhone: one tap asks once for the compass, so the arrow turns when you turn. */
function CompassButton({ onDeclined }: CompassButtonProps) {
  const [isAsking, setIsAsking] = useState(false)

  return (
    <button
      type="button"
      className="map-compass"
      disabled={isAsking}
      onClick={async () => {
        setIsAsking(true)
        if (!(await askCompassPermission())) onDeclined()
        setIsAsking(false)
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="m15.5 8.5-2 5-5 2 2-5z" />
      </svg>
      Show my direction
    </button>
  )
}

export default CompassButton
