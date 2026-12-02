import { reportAge } from '../reports/reportAge.ts'
import type { RouteRecommendation } from './routeChoice.ts'

type RouteChoiceReasonProps = {
  index: number
  recommendation?: RouteRecommendation
  now?: Date
}

function RouteChoiceReason({ index, recommendation, now }: RouteChoiceReasonProps) {
  if (!recommendation) return null
  const score = recommendation.scores[index]
  const avoided = index === recommendation.index ? recommendation.avoidedReport : undefined
  const extraMinutes = Math.ceil(recommendation.extraSeconds / 60)
  return (
    <>
      {avoided && (
        <span className="route-description">
          Avoids a spot reported {reportAge(avoided.reportedAt, now)}
          {extraMinutes > 0 && ` · ${extraMinutes} min longer`}
        </span>
      )}
      {avoided && (score?.recentCount ?? 0) > 0 && ' '}
      {(score?.recentCount ?? 0) > 0 && (
        <span className="route-description">
          {score.recentCount === 1
            ? '1 recent report on this route'
            : `${score.recentCount} recent reports on this route`}
        </span>
      )}
    </>
  )
}

export default RouteChoiceReason
