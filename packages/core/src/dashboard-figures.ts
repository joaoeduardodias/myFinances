import type { CardsSummary, FlowMonth } from './http/dashboard'

/** Result of one flow month: credits - debits - card purchases. */
export function flowMonthResultCents(month: FlowMonth): number {
  return month.creditCents - month.debitCents - month.cardCents
}

/** Result of the current (last) flow month; zero when the flow is empty. */
export function monthResultCents(flow: FlowMonth[]): number {
  const current = flow[flow.length - 1]
  return current ? flowMonthResultCents(current) : 0
}

/** Percent of the card limit in use (0-100); null when there is no limit to compare. */
export function cardLimitShare({
  limitCents,
  limitUsedCents,
}: CardsSummary): number | null {
  if (!limitCents || limitCents <= 0) return null
  return Math.round(Math.min(Math.max(limitUsedCents / limitCents, 0), 1) * 100)
}
