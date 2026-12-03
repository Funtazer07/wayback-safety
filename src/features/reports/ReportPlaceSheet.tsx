import { useEffect, useState } from 'react'
import type { LngLat } from '../map/geometry.ts'
import ReportCategoryPicker from './ReportCategoryPicker.tsx'
import ReportReasonStep from './ReportReasonStep.tsx'
import { reportReasons } from './reportReasons.ts'
import {
  quietReportingAvailable,
  type NewPlaceReport,
  type ReportCategory,
  type ReportReason,
} from './reports.ts'
import './reports.css'

type ReportPlaceSheetProps = {
  /** Where the user is now. null while the phone is still looking. */
  position: LngLat | null
  isLocationOff: boolean
  onClose: () => void
  /** The finished report. The map holds it a moment so it can be undone, then sends it. */
  onSend: (report: NewPlaceReport) => void
}

/** The report form: a category, for some categories a reason, and the spot where the user is. */
function ReportPlaceSheet({ position, isLocationOff, onClose, onSend }: ReportPlaceSheetProps) {
  const [category, setCategory] = useState<ReportCategory | null>(null)
  const [canReportQuiet, setCanReportQuiet] = useState(false)
  useEffect(() => {
    let isCurrent = true
    quietReportingAvailable()
      .then((available) => {
        if (isCurrent) setCanReportQuiet(available)
      })
      .catch(() => {})
    return () => {
      isCurrent = false
    }
  }, [])
  const reasonStep = category ? reportReasons[category] : undefined

  function handleSend(chosenReason?: ReportReason) {
    if (!category || !position) return
    const [longitude, latitude] = position
    onSend({ category, latitude, longitude, reason: chosenReason })
  }

  const locationStatus = !position && (
    <p className="small" role="status">
      {isLocationOff
        ? 'Turn on location to report the spot where you are.'
        : 'Looking for where you are…'}
    </p>
  )

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        className="sheet report-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-place-title"
        onClick={(event) => event.stopPropagation()}
      >
        {reasonStep ? (
          <ReportReasonStep
            question={reasonStep.question}
            reasons={reasonStep.reasons}
            canSend={Boolean(position)}
            onSend={handleSend}
            onBack={() => setCategory(null)}
            onCancel={onClose}
          >
            {locationStatus}
          </ReportReasonStep>
        ) : (
          <>
            <h2 id="report-place-title">Report this spot</h2>
            <p className="report-subtitle">Anonymous · one approximate location</p>
            <ReportCategoryPicker
              chosen={category}
              onChoose={setCategory}
              canReportQuiet={canReportQuiet}
            />
            <div className="report-details" hidden={!category}>
              {locationStatus}
              <button
                type="button"
                className="button-primary"
                disabled={!category || !position}
                onClick={() => handleSend()}
              >
                Send report
              </button>
            </div>
            <button type="button" className="report-close" aria-label="Cancel" onClick={onClose}>
              <span aria-hidden="true">×</span>
            </button>
          </>
        )}
      </section>
    </div>
  )
}

export default ReportPlaceSheet
