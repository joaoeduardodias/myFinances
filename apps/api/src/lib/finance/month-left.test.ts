import { describe, expect, it } from 'vitest'

import { monthLeft } from './month-left'
import type { ProjectionRecurrence, ProjectionTx } from './projection'

const today = '2026-10-25'

function bill(overrides: Partial<ProjectionRecurrence> = {}): ProjectionRecurrence {
  return {
    id: 'bill',
    accountId: 'bank',
    accountType: 'BANK',
    direction: 'OUT',
    description: 'Rent',
    descriptionKey: 'rent',
    expectedAmountCents: 150000,
    dayRule: 'DAY_OF_MONTH',
    dayValue: 30,
    nonBusinessDayPolicy: 'ANTICIPATE',
    ...overrides,
  }
}

function monthLeftWith(recurrences: ProjectionRecurrence[], transactions: ProjectionTx[] = [], now = today) {
  return monthLeft({
    today: now,
    accounts: [{ type: 'BANK', balanceCents: 500000 }],
    investmentsCents: 0,
    recurrences,
    transactions,
  })
}

describe('monthLeft', () => {
  it('sums cash and investments and subtracts card bills', () => {
    const result = monthLeft({
      today,
      accounts: [
        { type: 'BANK', balanceCents: 500000 },
        { type: 'WALLET', balanceCents: 10000 },
        { type: 'CREDIT', balanceCents: 90000 },
      ],
      investmentsCents: 250000,
      recurrences: [],
      transactions: [],
    })
    expect(result).toEqual({
      totalCents: 670000,
      cashCents: 510000,
      investmentsCents: 250000,
      cardBillsCents: 90000,
      billsCents: 0,
      billsCount: 0,
    })
  })

  it('subtracts a bill due later this month', () => {
    const result = monthLeftWith([bill()])
    expect(result.billsCents).toBe(150000)
    expect(result.billsCount).toBe(1)
    expect(result.totalCents).toBe(350000)
  })

  it('subtracts a late bill not paid this month', () => {
    const result = monthLeftWith([bill({ dayValue: 10, expectedAmountCents: 40000 })])
    expect(result.billsCents).toBe(40000)
    expect(result.billsCount).toBe(1)
  })

  it('ignores a bill already paid this month', () => {
    const paid: ProjectionTx = {
      accountId: 'bank',
      date: '2026-10-10',
      amountCents: -40000,
      descriptionKey: 'rent',
      isTransfer: false,
      recurrenceId: 'bill',
    }
    const result = monthLeftWith([bill({ dayValue: 10, expectedAmountCents: 40000 })], [paid])
    expect(result.billsCount).toBe(0)
  })

  it('counts a bill without account', () => {
    const result = monthLeftWith([bill({ accountId: null, accountType: null })])
    expect(result.billsCount).toBe(1)
  })

  it('ignores card, payroll, external, paid off and incoming recurrences', () => {
    const result = monthLeftWith([
      bill({ id: 'card', accountType: 'CREDIT' }),
      bill({ id: 'payroll', payrollDeduction: true }),
      bill({ id: 'external', kind: 'EXTERNAL' }),
      bill({ id: 'paid-off', paidOff: true }),
      bill({ id: 'income', direction: 'IN' }),
    ])
    expect(result.billsCount).toBe(0)
    expect(result.billsCents).toBe(0)
  })

  it("only looks at the current month's occurrence on the last day of the month", () => {
    const paidOnFirst: ProjectionTx = {
      accountId: 'bank',
      date: '2026-10-01',
      amountCents: -150000,
      descriptionKey: 'rent',
      isTransfer: false,
      recurrenceId: 'bill',
    }
    expect(monthLeftWith([bill({ dayValue: 1 })], [paidOnFirst], '2026-10-31').billsCount).toBe(0)
    // Unpaid, the day-1 bill is a late October bill; November's is never counted.
    expect(monthLeftWith([bill({ dayValue: 1 })], [], '2026-10-31').billsCount).toBe(1)
  })

  it('counts the new month occurrence on the first day, whatever happened last month', () => {
    const paidLastMonth: ProjectionTx = {
      accountId: 'bank',
      date: '2026-10-30',
      amountCents: -150000,
      descriptionKey: 'rent',
      isTransfer: false,
      recurrenceId: 'bill',
    }
    // Day 30 on Nov 1 is November's occurrence (due Nov 30), not October's.
    expect(monthLeftWith([bill({ dayValue: 30 })], [], '2026-11-01').billsCount).toBe(1)
    expect(monthLeftWith([bill({ dayValue: 30 })], [paidLastMonth], '2026-11-01').billsCount).toBe(1)
    // KEEP: Nov 1 2026 is a Sunday, and ANTICIPATE would move the bill back to Oct 30.
    expect(monthLeftWith([bill({ dayValue: 1, nonBusinessDayPolicy: 'KEEP' })], [], '2026-11-01').billsCount).toBe(1)
  })
})
