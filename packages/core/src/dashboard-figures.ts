import type { FlowMonth } from './http/dashboard'

/** Result of one flow month: credits - debits - card purchases. */
export function flowMonthResultCents(month: FlowMonth): number {
  return month.creditCents - month.debitCents - month.cardCents
}
