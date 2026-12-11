import { describe, expect, it } from 'vitest'

import { installmentProgress, monthlyPaymentCents, rateLabel } from './loan-terms'

const monthly = {
  periodicity: 'MONTHLY',
  amortization: 'PRICE',
  nextInstallmentCents: null,
  outstandingBalanceCents: 10_000_000,
  annualRate: 0.12,
  remainingMonths: 120,
}

describe('monthlyPaymentCents', () => {
  it('uses the installment Pluggy sends for a monthly contract', () => {
    expect(monthlyPaymentCents({ ...monthly, nextInstallmentCents: 98_000 })).toBe(98_000)
  })

  it('computes the PRICE installment from balance, CET and remaining months', () => {
    // 12% a.a. ≈ 0.9489% a.m.; R$ 100.000 em 120 meses ≈ R$ 1.399,47.
    expect(monthlyPaymentCents(monthly)).toBe(139_947)
  })

  it('splits the balance evenly when the rate is zero', () => {
    expect(monthlyPaymentCents({ ...monthly, annualRate: 0, remainingMonths: 100 })).toBe(100_000)
  })

  it('has no monthly payment for a non-monthly contract', () => {
    expect(
      monthlyPaymentCents({ ...monthly, periodicity: 'WITHOUT_REGULAR_PERIODICITY', nextInstallmentCents: 50_000 }),
    ).toBeNull()
  })

  it('has no monthly payment when it cannot be derived', () => {
    expect(monthlyPaymentCents({ ...monthly, amortization: 'SAC' })).toBeNull()
    expect(monthlyPaymentCents({ ...monthly, annualRate: null })).toBeNull()
    expect(monthlyPaymentCents({ ...monthly, remainingMonths: null })).toBeNull()
    expect(monthlyPaymentCents({ ...monthly, remainingMonths: 0 })).toBeNull()
  })
})

describe('installmentProgress', () => {
  it('derives paid installments when both counts are months', () => {
    expect(installmentProgress({ remainingMonths: 300, totalMonths: 360 })).toEqual({ paid: 60, total: 360, remaining: 300 })
  })

  it('has no progress when a count is missing or inconsistent', () => {
    expect(installmentProgress({ remainingMonths: null, totalMonths: 360 })).toBeNull()
    expect(installmentProgress({ remainingMonths: 300, totalMonths: null })).toBeNull()
    expect(installmentProgress({ remainingMonths: 400, totalMonths: 360 })).toBeNull()
  })
})

describe('rateLabel', () => {
  it('describes indexed and fixed rates', () => {
    expect(rateLabel(100, 'CDI')).toBe('100% do CDI')
    expect(rateLabel(110.5, 'SELIC')).toBe('110,5% da Selic')
    expect(rateLabel(6.2, 'IPCA')).toBe('IPCA + 6,2% a.a.')
    expect(rateLabel(12, 'PRE_FIXADO')).toBe('12% a.a.')
  })

  it('has no label without a rate or with an unknown index', () => {
    expect(rateLabel(null, 'CDI')).toBeNull()
    expect(rateLabel(100, null)).toBeNull()
    expect(rateLabel(100, 'IGPM')).toBeNull()
  })
})
