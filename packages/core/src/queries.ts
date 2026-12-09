import { type Dashboard, getDashboard } from './http/dashboard'
import { getTransactionReview, type TransactionReview } from './http/review'
import type { StatementFilters } from './statement-filters'

export function dashboardQuery() {
  return {
    queryKey: ['dashboard'] as const,
    queryFn: (): Promise<Dashboard> => getDashboard(),
  }
}

export function transactionReviewQuery() {
  return {
    queryKey: ['transaction-review'] as const,
    queryFn: (): Promise<TransactionReview> => getTransactionReview(),
  }
}

export function transactionsQueryKey(filters: StatementFilters) {
  return ['transactions', filters] as const
}
