import type { ReactNode } from 'react'
import { reasonLabels } from './reportReasons.ts'
import type { ReportReason } from './reports.ts'

type ReportReasonStepProps = {
  question: string
  reasons: ReportReason[]
  /** False while a report is on its way or there is no location yet. */
  canSend: boolean
  onSend: (reason?: ReportReason) => void
  onBack: () => void
  onCancel: () => void
  /** Location and error messages, shown above the buttons. */
  children?: ReactNode
}

/** After Feels unsafe or Other: one tap on a reason sends the report, or it is sent without one. */
function ReportReasonStep({
  question,
  reasons,
  canSend,
  onSend,
  onBack,
  onCancel,
  children,
}: ReportReasonStepProps) {
  return (
    <>
      <button type="button" className="button-link report-back" onClick={onBack}>
        <span aria-hidden="true">‹ </span>Back to categories
      </button>
      <h2 id="report-place-title">{question}</h2>
      <p className="report-subtitle">
        Anonymous · one approximate location. Tap a reason, or send without one.
      </p>
      <div className="report-reasons" role="group" aria-label={question}>
        {reasons.map((reason) => (
          <button
            key={reason}
            type="button"
            className="report-reason"
            disabled={!canSend}
            onClick={() => onSend(reason)}
          >
            {reasonLabels[reason]}
            <span aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      {children}
      <button type="button" className="report-skip" disabled={!canSend} onClick={() => onSend()}>
        Send without a reason
      </button>
      <button type="button" className="button-link" onClick={onCancel}>
        Cancel
      </button>
    </>
  )
}

export default ReportReasonStep
