import { describe, expect, it } from 'vitest'

import type { CategoryLimits } from './http/limits'
import {
  dueTimeline,
  isPaceHigh,
  limitStatusText,
  limitTone,
  marginText,
  paceText,
  planningSummary,
} from './planning-presentation'

const data: CategoryLimits = {
  month: '2026-12',
  limits: [
    {
      category: 'Mercado',
      status: 'ACTIVE',
      limitCents: 100_000,
      proposedCents: null,
      spentCents: 60_000,
    },
    {
      category: 'Lazer',
      status: 'ACTIVE',
      limitCents: 50_000,
      proposedCents: null,
      spentCents: 30_000,
    },
    {
      category: 'Delivery',
      status: 'NEW',
      limitCents: null,
      proposedCents: 20_000,
      spentCents: 10_000,
    },
    {
      category: 'Pets',
      status: 'DECLINED',
      limitCents: null,
      proposedCents: null,
      spentCents: 5_000,
    },
  ],
  plannedIncomeCents: 500_000,
  debtInstallmentsCents: 150_000,
  daysElapsed: 15,
  daysInMonth: 31,
  reserve: {
    savedCents: 0,
    targetMonths: 6,
    targetCents: null,
    missingCents: null,
  },
}

describe('planningSummary', () => {
  it('budgets the active limits plus the debt installments', () => {
    expect(planningSummary(data)).toEqual({
      plannedIncomeCents: 500_000,
      budgetedCents: 300_000,
      marginCents: 200_000,
      limitsSpentCents: 90_000,
      limitsTotalCents: 150_000,
      usedShare: 0.6,
    })
  })

  it('has no margin without planned income', () => {
    expect(
      planningSummary({ ...data, plannedIncomeCents: null }).marginCents,
    ).toBeNull()
  })

  it('has no used share without active limits', () => {
    expect(planningSummary({ ...data, limits: [] }).usedShare).toBeNull()
  })
})

describe('marginText', () => {
  it('shows what is missing when the margin is negative', () => {
    expect(marginText(-12_345)).toBe('Faltam R$ 123,45')
    expect(marginText(12_345)).toBe('R$ 123,45')
  })
})

describe('limitTone', () => {
  it('turns into a warning at 90% and over only above the limit', () => {
    expect(limitTone(89_999, 100_000)).toBe('ok')
    expect(limitTone(90_000, 100_000)).toBe('warning')
    expect(limitTone(100_000, 100_000)).toBe('warning')
    expect(limitTone(100_001, 100_000)).toBe('over')
  })
})

describe('limitStatusText', () => {
  it('tells how much passed the limit', () => {
    expect(limitStatusText(110_000, 100_000)).toBe('Passou R$ 100,00')
    expect(limitStatusText(100_000, 100_000)).toBeNull()
  })
})

describe('isPaceHigh', () => {
  const base = { limitCents: 100_000, daysInMonth: 30 }

  it('flags spending ahead of the month pace once half is gone', () => {
    expect(isPaceHigh({ ...base, spentCents: 60_000, daysElapsed: 10 })).toBe(
      true,
    )
  })

  it('does not flag spending below the pace', () => {
    expect(isPaceHigh({ ...base, spentCents: 60_000, daysElapsed: 25 })).toBe(
      false,
    )
  })

  it('does not flag less than half of the limit', () => {
    expect(isPaceHigh({ ...base, spentCents: 40_000, daysElapsed: 5 })).toBe(
      false,
    )
  })

  it('does not flag a limit already passed', () => {
    expect(isPaceHigh({ ...base, spentCents: 110_000, daysElapsed: 5 })).toBe(
      false,
    )
  })

  it('names the day', () => {
    expect(paceText(10)).toBe('Ritmo alto para o dia 10')
  })
})

describe('dueTimeline', () => {
  it('lists payables by date and the next income at the end', () => {
    const items = dueTimeline({
      payables: [
        {
          kind: 'RECURRENCE',
          refId: 'rent',
          description: 'Aluguel',
          dueDate: '2026-10-20',
          amountCents: 150_000,
        },
        {
          kind: 'BILL',
          refId: 'card:2026-10-10',
          description: 'Fatura',
          dueDate: '2026-10-10',
          amountCents: 80_000,
        },
      ],
      nextIncome: {
        recurrenceId: 'salary',
        description: 'Salário',
        date: '2026-10-30',
        amountCents: 500_000,
      },
    })
    expect(items).toEqual([
      {
        key: 'BILL:card:2026-10-10:2026-10-10',
        kind: 'BILL',
        date: '2026-10-10',
        description: 'Fatura',
        amountCents: -80_000,
      },
      {
        key: 'RECURRENCE:rent:2026-10-20',
        kind: 'RECURRENCE',
        date: '2026-10-20',
        description: 'Aluguel',
        amountCents: -150_000,
      },
      {
        key: 'INCOME:salary',
        kind: 'INCOME',
        date: '2026-10-30',
        description: 'Salário',
        amountCents: 500_000,
      },
    ])
  })

  it('has only the payables without income configured', () => {
    expect(dueTimeline({ payables: [], nextIncome: null })).toEqual([])
  })
})
