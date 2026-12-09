import { getApi } from './client'
import type { Recurrence } from './recurrences'
import type { Transaction } from './transactions'

export interface TransactionReview {
  recurrences: { total: number; items: Recurrence[] }
  transfers: { total: number; items: Transaction[] }
  uncategorized: { total: number; items: Transaction[] }
}

export function getTransactionReview() {
  return getApi().get('transactions/review').json<TransactionReview>()
}

export async function confirmRecurrence(id: string) {
  await getApi().patch(`recurrences/${id}`, { json: { status: 'CONFIRMED' } })
}
