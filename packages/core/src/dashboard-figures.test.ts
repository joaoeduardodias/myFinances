import { describe, expect, it } from 'vitest'

import {
  cardLimitShare,
  flowMonthResultCents,
  monthResultCents,
} from './dashboard-figures'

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

describe('monthResultCents', () => {
  it('uses the last month of the flow', () => {
    expect(
      monthResultCents([month(1, 0, 0), month(500000, 120000, 45000)]),
    ).toBe(335000)
  })

  it('is zero for an empty flow', () => {
    expect(monthResultCents([])).toBe(0)
  })

  it('can be negative', () => {
    expect(monthResultCents([month(0, 20000, 0)])).toBe(-20000)
  })
})

describe('cardLimitShare', () => {
  const cards = (limitCents: number | null, limitUsedCents: number) => ({
    totalCents: 0,
    limitCents,
    limitUsedCents,
    items: [],
  })

  it('rounds the used share of the limit to a percent', () => {
    expect(cardLimitShare(cards(584707, 488539))).toBe(84)
  })

  it('is null without a limit', () => {
    expect(cardLimitShare(cards(null, 0))).toBeNull()
  })

  it('is null when the limit is zero', () => {
    expect(cardLimitShare(cards(0, 100))).toBeNull()
  })

  it('stays between 0 and 100', () => {
    expect(cardLimitShare(cards(1000, 5000))).toBe(100)
    expect(cardLimitShare(cards(1000, -5000))).toBe(0)
  })
})
