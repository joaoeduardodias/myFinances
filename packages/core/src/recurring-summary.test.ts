import { describe, expect, it } from 'vitest'

import type { Recurrence } from './http/recurrences'
import {
  groupDetail,
  groupItems,
  RECURRENCE_GROUPS,
  recurrencesInTab,
  recurrenceTab,
  recurringSummary,
  sortByNextDate,
  sumExpectedCents,
  tabCounts,
} from './recurring-summary'

function make(overrides: Partial<Recurrence> = {}): Recurrence {
  return {
    id: 'r1',
    accountId: null,
    kind: 'MONTHLY',
    description: 'Aluguel',
    direction: 'OUT',
    expectedAmountCents: 100_000,
    dayRule: 'DAY_OF_MONTH',
    dayValue: 5,
    nonBusinessDayPolicy: 'KEEP',
    status: 'CONFIRMED',
    remainingInstallments: null,
    payrollDeduction: false,
    payrollSourceId: null,
    payrollSource: null,
    account: null,
    paidOff: false,
    monthStatus: null,
    linkedCount: 0,
    lastLinkedDate: null,
    loan: null,
    ...overrides,
  }
}

const paid = { state: 'PAID', date: '2026-12-05', days: 0 } as const
const due = { state: 'DUE', date: '2026-12-20', days: 3 } as const

describe('recurrenceTab', () => {
  it('sends dismissed, paid off and confirmed to their tabs', () => {
    expect(recurrenceTab(make({ status: 'DISMISSED' }))).toBe('DISMISSED')
    expect(recurrenceTab(make({ paidOff: true }))).toBe('PAID_OFF')
    expect(recurrenceTab(make())).toBe('ACTIVE')
  })

  it('keeps suggestions out of every tab', () => {
    expect(recurrenceTab(make({ status: 'SUGGESTED' }))).toBeNull()
  })
})

describe('recurringSummary', () => {
  it('splits monthly outflow, inflow, external inflow and loans left', () => {
    const list = [
      make({ id: 'a', expectedAmountCents: 100_000, monthStatus: paid }),
      make({
        id: 'b',
        kind: 'LOAN',
        expectedAmountCents: 30_000,
        monthStatus: due,
        loan: { remaining: 4, remainingCents: 120_000, endMonth: '2027-04' },
      }),
      make({
        id: 'c',
        direction: 'IN',
        expectedAmountCents: 500_000,
        monthStatus: paid,
      }),
      make({
        id: 'd',
        kind: 'EXTERNAL',
        direction: 'IN',
        expectedAmountCents: 90_000,
      }),
    ]
    expect(recurringSummary(list)).toEqual({
      outCents: 130_000,
      incomingCents: 590_000,
      externalIncomingCents: 90_000,
      paidCount: 2,
      trackedCount: 3,
      paidPercent: 67,
      loansLeftCents: 120_000,
    })
  })

  it('leaves payroll-deducted and external outflow out of what leaves per month', () => {
    const list = [
      make({ id: 'a', payrollDeduction: true, expectedAmountCents: 40_000 }),
      make({ id: 'b', kind: 'EXTERNAL', expectedAmountCents: 90_000 }),
    ]
    expect(recurringSummary(list).outCents).toBe(0)
  })

  it('ignores suggested, dismissed and paid off items', () => {
    const list = [
      make({ id: 'a', status: 'SUGGESTED' }),
      make({ id: 'b', status: 'DISMISSED' }),
      make({ id: 'c', paidOff: true }),
    ]
    expect(recurringSummary(list).outCents).toBe(0)
  })

  it('has zero percent when nothing is tracked', () => {
    expect(recurringSummary([]).paidPercent).toBe(0)
  })
})

describe('groups', () => {
  const list = [
    make({ id: 'bill' }),
    make({ id: 'income', direction: 'IN' }),
    make({ id: 'loan', kind: 'LOAN' }),
    make({ id: 'ext', kind: 'EXTERNAL' }),
  ]

  it('lists the four groups in display order', () => {
    expect(RECURRENCE_GROUPS.map((g) => g.title)).toEqual([
      'Contas do mês',
      'Recebimentos',
      'Empréstimos',
      'Fora da Pluggy',
    ])
  })

  it('puts each item in exactly one group', () => {
    const ids = RECURRENCE_GROUPS.map((g) =>
      groupItems(g, list).map((r) => r.id),
    )
    expect(ids).toEqual([['bill'], ['income'], ['loan'], ['ext']])
  })

  it('describes paid counts per group', () => {
    const [bills, incomes, , external] = RECURRENCE_GROUPS
    const items = [make({ monthStatus: paid }), make({ monthStatus: due })]
    expect(groupDetail(bills, items)).toBe('1 de 2 pagos')
    expect(groupDetail(incomes, items)).toBe('1 de 2 recebidos')
    expect(groupDetail(external, items)).toBe('lançados à mão')
    expect(groupDetail(bills, [make()])).toBe('')
  })
})

describe('tabs and ordering', () => {
  const list = [
    make({ id: 'a', description: 'Netflix' }),
    make({ id: 'b', description: 'Aluguel', status: 'DISMISSED' }),
    make({ id: 'c', description: 'Carro', paidOff: true }),
  ]

  it('counts per tab', () => {
    expect(tabCounts(list)).toEqual({ ACTIVE: 1, PAID_OFF: 1, DISMISSED: 1 })
  })

  it('filters by tab and by accent-aware, case-insensitive search', () => {
    expect(recurrencesInTab(list, 'ACTIVE', '').map((r) => r.id)).toEqual(['a'])
    expect(
      recurrencesInTab(list, 'DISMISSED', '  ALUG ').map((r) => r.id),
    ).toEqual(['b'])
    expect(recurrencesInTab(list, 'ACTIVE', 'zzz')).toEqual([])
  })

  it('sorts by month status day, then by description, falling back to the rule day', () => {
    const sorted = sortByNextDate([
      make({ id: 'z', description: 'Z', dayValue: 20 }),
      make({
        id: 'm',
        description: 'M',
        monthStatus: { state: 'DUE', date: '2026-12-03', days: 3 },
      }),
      make({ id: 'a', description: 'A', dayValue: 20 }),
    ])
    expect(sorted.map((r) => r.id)).toEqual(['m', 'a', 'z'])
  })

  it('sums expected cents', () => {
    expect(sumExpectedCents(list)).toBe(300_000)
  })
})
