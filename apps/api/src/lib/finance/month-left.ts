import type { IsoDate } from '@/lib/today'

import type { OverviewAccount } from './accounts-overview'
import { type AccountType, affectsCash, type ProjectionRecurrence, type ProjectionTx } from './projection'
import { monthStatus } from './recurrence-progress'

export type MonthLeft = {
  totalCents: number
  /** BANK + WALLET balances. */
  cashCents: number
  investmentsCents: number
  /** Sum of CREDIT balances (positive = owed). */
  cardBillsCents: number
  /** Unpaid recurrences this month. */
  billsCents: number
  billsCount: number
}

function sumBalances(accounts: Pick<OverviewAccount, 'type' | 'balanceCents'>[], types: AccountType[]): number {
  return accounts.filter((a) => types.includes(a.type)).reduce((sum, a) => sum + a.balanceCents, 0)
}

/** Money left for the month: cash + investments − card bills − bills still unpaid this month. */
export function monthLeft(input: {
  today: IsoDate
  accounts: Pick<OverviewAccount, 'type' | 'balanceCents'>[]
  investmentsCents: number
  recurrences: ProjectionRecurrence[]
  transactions: ProjectionTx[]
}): MonthLeft {
  const cashCents = sumBalances(input.accounts, ['BANK', 'WALLET'])
  const cardBillsCents = sumBalances(input.accounts, ['CREDIT'])
  const unpaid = input.recurrences.filter((rec) => {
    if (rec.direction !== 'OUT' || !affectsCash(rec)) return false
    const state = monthStatus(rec, input.today, input.transactions)?.state
    return state === 'DUE' || state === 'LATE'
  })
  const billsCents = unpaid.reduce((sum, rec) => sum + rec.expectedAmountCents, 0)
  return {
    totalCents: cashCents + input.investmentsCents - cardBillsCents - billsCents,
    cashCents,
    investmentsCents: input.investmentsCents,
    cardBillsCents,
    billsCents,
    billsCount: unpaid.length,
  }
}
