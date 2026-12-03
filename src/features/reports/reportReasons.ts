import type { ReportCategory, ReportReason } from './reports.ts'

export const reasonLabels: Record<ReportReason, string> = {
  harassment: 'Harassment',
  being_followed: 'Being followed',
  threatening_behaviour: 'Threatening behaviour',
  fighting_nearby: 'Fighting nearby',
  unwanted_approach: 'Unwanted approach',
  unsafe_path: 'Unsafe walking path',
  other: 'Other',
}

/** The categories that ask for a reason, with the question and the reasons in screen order. */
export const reportReasons: Partial<
  Record<ReportCategory, { question: string; reasons: ReportReason[] }>
> = {
  unsafe: {
    question: 'What made you feel unsafe?',
    reasons: [
      'harassment',
      'being_followed',
      'threatening_behaviour',
      'fighting_nearby',
      'unwanted_approach',
      'other',
    ],
  },
  other: {
    question: 'What did you notice?',
    reasons: ['unsafe_path', 'other'],
  },
}
