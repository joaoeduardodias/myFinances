import type { IsoDate } from '@/lib/today'

import type { AdvisorPack } from './pack'

export type PaymentMethod = 'CASH' | 'CARD' | 'BOOKLET'

export type PurchaseInput = { totalCents: number; installments: number; paymentMethod: PaymentMethod }

export type PurchaseResult = {
  installmentCents: number
  spendable: { beforeCents: number; afterCents: number; untilDate: IsoDate | null; noIncomeConfigured: boolean }
  typicalSurplus: { beforeCents: number; afterCents: number } | null
  /** `month` is `YYYY-MM`. */
  wait: { months: number; month: string } | null
}

type PackMonth = AdvisorPack['months'][number]

const SURPLUS_MONTHS = 6

/** Other income (refunds, one-offs) stays out: the advisor rules keep it out of plans. */
function surplusCents(m: PackMonth): number {
  return m.incomeCents - (m.essentialCents + m.avoidableCents + m.emergencyCents + m.debtCents + m.unclassifiedCents)
}

export function medianSurplusCents(
  months: PackMonth[],
  currentMonth: string,
  historyStartMonth: string | null,
): number | null {
  const values = months
    .filter((m) => m.month < currentMonth && m.incomeCents > 0 && (!historyStartMonth || m.month >= historyStartMonth))
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-SURPLUS_MONTHS)
    .map(surplusCents)
    .sort((a, b) => a - b)
  if (values.length === 0) return null
  const middle = Math.floor(values.length / 2)
  return values.length % 2 === 1 ? values[middle] : Math.round((values[middle - 1] + values[middle]) / 2)
}

function addMonths(month: string, count: number): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const index = year * 12 + (monthNumber - 1) + count
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

export function installmentCents(input: PurchaseInput): number {
  return input.paymentMethod === 'CASH' ? input.totalCents : Math.ceil(input.totalCents / input.installments)
}

export function simulatePurchase(
  pack: Pick<AdvisorPack, 'today' | 'spendable' | 'months' | 'historyStartMonth'>,
  input: PurchaseInput,
): PurchaseResult {
  const currentMonth = pack.today.slice(0, 7)
  const installment = installmentCents(input)
  const spendableCents = pack.spendable.availableCents
  const median = medianSurplusCents(pack.months, currentMonth, pack.historyStartMonth)

  let wait: PurchaseResult['wait'] = null
  if (spendableCents >= input.totalCents) {
    wait = { months: 0, month: currentMonth }
  } else if (median !== null && median > 0) {
    const months = Math.ceil(input.totalCents / median)
    wait = { months, month: addMonths(currentMonth, months) }
  }

  return {
    installmentCents: installment,
    spendable: {
      beforeCents: spendableCents,
      afterCents: spendableCents - installment,
      untilDate: pack.spendable.untilDate,
      noIncomeConfigured: pack.spendable.noIncomeConfigured,
    },
    typicalSurplus: median === null ? null : { beforeCents: median, afterCents: median - installment },
    wait,
  }
}
