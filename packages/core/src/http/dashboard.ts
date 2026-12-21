import type { IsoDate } from '../types'

import { getApi } from './client'
import { PLUGGY_SYNC_TIMEOUT_MS } from './connections'

export interface Payable {
  kind: 'BILL' | 'RECURRENCE'
  refId: string
  description: string
  dueDate: IsoDate
  amountCents: number
}

export interface AccountLine {
  id: string
  name: string
  number: string | null
  balanceCents: number
}

export interface BankGroup {
  key: string
  kind: 'BANK' | 'WALLET'
  name: string
  logoUrl: string | null
  balanceCents: number
  accounts: AccountLine[]
}

export interface CardsSummary {
  totalCents: number
  /** Soma dos limites; os cartões sem limite ficam fora dela e de `limitUsedCents`. */
  limitCents: number | null
  limitUsedCents: number
  items: (AccountLine & { creditLimitCents: number | null })[]
}

/** Um mês do fluxo, sem transferências; os valores são positivos. */
export interface FlowMonth {
  /** 'YYYY-MM' */
  month: string
  creditCents: number
  debitCents: number
  cardCents: number
}

/** Dinheiro que sobra no mês: caixa + investimentos − faturas − contas ainda não pagas. */
export interface MonthLeft {
  totalCents: number
  cashCents: number
  investmentsCents: number
  cardBillsCents: number
  billsCents: number
  billsCount: number
}

export interface Dashboard {
  today: IsoDate
  balanceCents: number
  monthLeft: MonthLeft
  nextIncome: {
    recurrenceId: string
    description: string
    date: IsoDate
    amountCents: number
  } | null
  windowEnd: IsoDate
  days: number
  noIncomeConfigured: boolean
  payables: Payable[]
  payableTotalCents: number
  availableCents: number
  perDayCents: number
  cardsMissingCycle: { id: string; name: string }[]
  banks: { totalCents: number; groups: BankGroup[] }
  cards: CardsSummary
  /** Últimos 12 meses, do mais antigo ao atual. */
  flow: FlowMonth[]
}

export function getDashboard() {
  return getApi().get('dashboard').json<Dashboard>()
}

export function syncAll(force = false) {
  return getApi()
    .post('sync', { searchParams: { force }, timeout: PLUGGY_SYNC_TIMEOUT_MS })
    .json<{ synced: number }>()
}
