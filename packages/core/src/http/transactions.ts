import {
  type StatementFilters,
  statementFiltersToApiParams,
} from '../statement-filters'
import type { IsoDate } from '../types'

import { getApi } from './client'

export type AccountType = 'BANK' | 'CREDIT' | 'WALLET'
export type Necessity = 'ESSENTIAL' | 'AVOIDABLE'
/** Marca de uma transação; emergência não existe como padrão de categoria. */
export type TransactionNecessity = Necessity | 'EMERGENCY'
export type TransactionKind = 'income' | 'expense' | 'transfer'
export type TransactionSortColumn =
  | 'date'
  | 'description'
  | 'account'
  | 'category'
  | 'amount'

export interface Account {
  id: string
  type: AccountType
  name: string
  number: string | null
  balanceCents: number
  closingDay: number | null
  dueDay: number | null
  connectorName: string | null
}

export interface Transaction {
  id: string
  accountId: string
  date: IsoDate
  description: string
  amountCents: number
  category: string | null
  isTransfer: boolean
  source: 'PLUGGY' | 'MANUAL' | 'SYSTEM'
  account: { name: string; type: AccountType }
  /** Conta do outro lado, quando a transferência está pareada. */
  transferAccount: string | null
  necessity: TransactionNecessity | null
  recurrenceId: string | null
  installmentNumber: number | null
  totalInstallments: number | null
  descriptionLocked: boolean
  categoryLocked: boolean
}

export interface TransactionsPage {
  transactions: Transaction[]
  page: number
  totalPages: number
  /** Count of the whole filter, not only of this page. */
  total: number
  totals: { incomeCents: number; expenseCents: number; netCents: number }
  /** Saldo do dia, com os dias da página. */
  days: { date: IsoDate; netCents: number }[]
}

export interface ManualTransactionInput {
  date: IsoDate
  description: string
  amountCents: number
  category?: string
}

export async function listAccounts() {
  const { accounts } = await getApi()
    .get('accounts')
    .json<{ accounts: Account[] }>()
  return accounts
}

export async function listCategories() {
  const { categories } = await getApi()
    .get('categories')
    .json<{ categories: string[] }>()
  return categories
}

export function listTransactions(filters: StatementFilters) {
  return getApi()
    .get('transactions', { searchParams: statementFiltersToApiParams(filters) })
    .json<TransactionsPage>()
}

const DEFAULT_EXPORT_FILE_NAME = 'extrato.csv'

/** Lê os bytes crus: `text()` tiraria o BOM que o Excel precisa para os acentos. */
export async function exportTransactions(filters: StatementFilters) {
  const searchParams = new URLSearchParams()
  for (const [key, value] of statementFiltersToApiParams(filters)) {
    if (key !== 'page') searchParams.append(key, value)
  }
  const response = await getApi().get('transactions/export', { searchParams })
  const fileName =
    /filename="([^"]+)"/.exec(
      response.headers.get('content-disposition') ?? '',
    )?.[1] ?? DEFAULT_EXPORT_FILE_NAME
  return { fileName, bytes: new Uint8Array(await response.arrayBuffer()) }
}

/** Com `applyToSimilar`, vale também para as iguais (texto do banco, valor e conta). */
export async function setTransactionCategory(
  id: string,
  category: string,
  applyToSimilar = false,
) {
  await getApi().patch(`transactions/${id}/category`, {
    json: { category, applyToSimilar },
  })
}

export async function setTransactionTransfer(id: string, isTransfer: boolean) {
  await getApi().patch(`transactions/${id}/transfer`, { json: { isTransfer } })
}

export async function createManualTransaction(input: ManualTransactionInput) {
  await getApi().post('transactions', { json: input })
}

export async function deleteTransaction(id: string) {
  await getApi().delete(`transactions/${id}`)
}
