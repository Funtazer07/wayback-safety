import { useEffect, useEffectEvent, useState } from 'react'

// Assumption: 8 seconds is long enough to read one short line while walking. To check in the
// retest of SCRUM-153.
export const NOTICE_SECONDS = 8

type RouteNoticeProps = {
  /** The full reason. */
  text: string
  /** One short line, such as "New route · 1 min longer". Empty: the full text is shown and stays. */
  summary?: string
  onClose: () => void
}

/**
 * Why the route changed. In the test walk (SCRUM-153) walkers did not read the long reason while
 * walking and nobody closed it, so it now starts as one line that closes by itself. "Why?" shows
 * the full reason and keeps it open until the walker closes it.
 */
function RouteNotice({ text, summary = '', onClose }: RouteNoticeProps) {
  const [isOpen, setIsOpen] = useState(false)
  const isShort = summary !== '' && !isOpen

  // The parent passes a new onClose on every render (each GPS fix); the timer must not restart.
  const close = useEffectEvent(onClose)

  useEffect(() => {
    if (!isShort) return
    const timer = window.setTimeout(() => close(), NOTICE_SECONDS * 1000)
    return () => window.clearTimeout(timer)
  }, [isShort])

  return (
    <div className="map-toast map-route-notice">
      <p role="status">{isShort ? summary : text}</p>
      {isShort && (
        <button
          type="button"
          className="map-route-notice-why"
          aria-expanded={false}
          onClick={() => setIsOpen(true)}
        >
          Why?
        </button>
      )}
      <button type="button" className="map-route-notice-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
    </div>
  )
}

export default RouteNotice
