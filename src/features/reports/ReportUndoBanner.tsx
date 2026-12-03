import type { ReportCategory } from './reports.ts'
import { reasonLabels } from './reportReasons.ts'
import { UNDO_SECONDS, type PendingReport } from './usePendingReport.ts'
import './reports.css'

const titles: Record<ReportCategory, string> = {
  broken_light: 'Broken light report added',
  quiet: 'Quiet place report added',
  dark_area: 'Dark area report added',
  unsafe: 'Unsafe report added',
  other: 'Hazard report added',
}

type ReportUndoBannerProps = {
  pending: PendingReport
}

/** Shown at the top of the map right after a report, with a short time to undo it. */
function ReportUndoBanner({ pending }: ReportUndoBannerProps) {
  const item = pending.current
  if (!item) return null
  const { id, report, status } = item

  return (
    <section className="report-undo" aria-label="Report">
      <div className="report-undo-row">
        <div role="status">
          <strong>{status === 'failed' ? 'Report not sent' : titles[report.category]}</strong>
          {report.reason && <span>{reasonLabels[report.reason]}</span>}
          {status === 'sending' && <span>Sending…</span>}
        </div>
        {status === 'waiting' && (
          <button type="button" className="report-undo-button" onClick={() => pending.undo(id)}>
            Undo report
          </button>
        )}
      </div>
      {status === 'waiting' && (
        <>
          {/* key: a new report starts the bar again. */}
          <div
            key={id}
            className="report-undo-bar"
            style={{ animationDuration: `${UNDO_SECONDS}s` }}
            aria-hidden="true"
          />
          <p className="report-undo-note">Anonymous · one approximate location</p>
        </>
      )}
      {status === 'failed' && (
        <>
          <p role="alert">Could not send your report. Check your connection and try again.</p>
          <div className="report-undo-row">
            <button type="button" className="report-undo-button" onClick={() => pending.retry(id)}>
              Try again
            </button>
            <button type="button" className="button-link" onClick={() => pending.dismiss(id)}>
              Close
            </button>
          </div>
        </>
      )}
    </section>
  )
}

export default ReportUndoBanner
