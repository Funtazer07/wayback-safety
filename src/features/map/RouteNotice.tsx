type RouteNoticeProps = {
  text: string
  onClose: () => void
}

/** Stays until the walker closes it, so it can be read at a red light. */
function RouteNotice({ text, onClose }: RouteNoticeProps) {
  return (
    <div className="map-toast map-route-notice">
      <p role="status">{text}</p>
      <button type="button" className="map-route-notice-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
    </div>
  )
}

export default RouteNotice
