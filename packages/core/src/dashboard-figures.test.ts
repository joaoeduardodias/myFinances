import { describe, expect, it } from 'vitest'

import { flowMonthResultCents } from './dashboard-figures'

const month = (credit: number, debit: number, card: number) => ({
  month: '2026-10',
  creditCents: credit,
  debitCents: debit,
  cardCents: card,
})

describe('flowMonthResultCents', () => {
  it('is credits minus debits minus card purchases', () => {
    expect(flowMonthResultCents(month(500000, 120000, 45000))).toBe(335000)
  })
})
