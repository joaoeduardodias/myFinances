import { describe, expect, it } from 'vitest'

import {
  annualToMonthlyRate,
  compareDebtPayoff,
  debtsSummary,
  formatRate,
  investmentsSummary,
  presentValueCents,
  simulatePayoff,
} from './holdings'
import type { Debt, Investment } from './http/holdings'

function debt(over: Partial<Debt> = {}): Debt {
  return {
    id: 'd1',
    source: 'PLUGGY',
    name: 'Contrato',
    institution: 'Caixa',
    balanceCents: 100_000,
    balanceEstimated: false,
    annualRate: 0.12,
    monthlyPaymentCents: 5_000,
    paidInstallments: null,
    totalInstallments: null,
    remainingInstallments: null,
    endsOn: '2030-01',
    contractedOn: '2020-01',
    overdueInstallments: null,
    ...over,
  }
}

function investment(over: Partial<Investment> = {}): Investment {
  return {
    id: 'i1',
    name: 'CDB',
    institution: 'Nubank',
    issuer: null,
    subtype: 'CDB',
    balanceCents: 10_000,
    investedCents: 9_000,
    rateLabel: '100% do CDI',
    dueDate: '2028-01-01',
    ...over,
  }
}

describe('investmentsSummary', () => {
  it('adds balances and what was invested where known', () => {
    expect(
      investmentsSummary([
        investment(),
        investment({ balanceCents: 5_000, investedCents: null }),
      ]),
    ).toEqual({
      count: 2,
      balanceCents: 15_000,
      investedCents: 9_000,
    })
  })
})

describe('debtsSummary', () => {
  it('adds known balances and monthly payments and weights the cost by balance', () => {
    const summary = debtsSummary([
      debt({
        balanceCents: 300_000,
        annualRate: 0.1,
        monthlyPaymentCents: 10_000,
      }),
      debt({
        balanceCents: 100_000,
        annualRate: 0.3,
        monthlyPaymentCents: null,
      }),
      debt({
        balanceCents: 50_000,
        annualRate: null,
        source: 'MANUAL',
        balanceEstimated: true,
        monthlyPaymentCents: 2_000,
      }),
      debt({
        balanceCents: null,
        annualRate: null,
        monthlyPaymentCents: 1_000,
      }),
    ])
    expect(summary.count).toBe(4)
    expect(summary.balanceCents).toBe(450_000)
    expect(summary.monthlyCents).toBe(13_000)
    expect(summary.annualRate).toBeCloseTo(0.15, 10)
    expect(summary.monthlyRate).toBeCloseTo(annualToMonthlyRate(0.15), 10)
    expect(summary.hasEstimate).toBe(true)
  })

  it('has no cost without contracts with a rate', () => {
    expect(debtsSummary([debt({ annualRate: null })])).toMatchObject({
      annualRate: null,
      monthlyRate: null,
      hasEstimate: false,
    })
    expect(debtsSummary([])).toEqual({
      count: 0,
      balanceCents: 0,
      monthlyCents: 0,
      annualRate: null,
      monthlyRate: null,
      hasEstimate: false,
    })
  })
})

describe('rates', () => {
  it('converts an annual rate to the equivalent monthly one', () => {
    expect(annualToMonthlyRate(0.12)).toBeCloseTo(0.0094888, 6)
    expect(annualToMonthlyRate(0)).toBe(0)
  })

  it('formats a fraction as a Brazilian percentage', () => {
    expect(formatRate(0.0525)).toBe('5,25%')
    expect(formatRate(0.009489)).toBe('0,95%')
    expect(formatRate(1.7212)).toBe('172,12%')
  })
})

describe('presentValueCents', () => {
  it('is what the remaining installments are worth today at the rate', () => {
    // R$ 1.000 em 12 parcelas a 1% a.m. ≈ R$ 11.255,08.
    expect(presentValueCents(100_000, 0.01, 12)).toBe(1_125_508)
    expect(presentValueCents(100_000, 0, 12)).toBe(1_200_000)
  })
})

describe('simulatePayoff', () => {
  it('pays a zero-rate debt in balance / payment months, without interest', () => {
    expect(
      simulatePayoff({
        balanceCents: 100_000,
        monthlyRate: 0,
        paymentCents: 30_000,
      }),
    ).toEqual({ months: 4, interestCents: 0 })
  })

  it('charges monthly interest on the balance until the last, smaller payment', () => {
    // R$ 1.000 a 1% a.m. pagando R$ 100: 11 meses.
    const result = simulatePayoff({
      balanceCents: 100_000,
      monthlyRate: 0.01,
      paymentCents: 10_000,
    })
    expect(result?.months).toBe(11)
    expect(result?.interestCents).toBeGreaterThan(5_000)
    expect(result?.interestCents).toBeLessThan(6_000)
  })

  it('never ends when the payment does not cover the interest', () => {
    expect(
      simulatePayoff({
        balanceCents: 100_000,
        monthlyRate: 0.02,
        paymentCents: 2_000,
      }),
    ).toBeNull()
  })

  it('gives up past 600 months', () => {
    expect(
      simulatePayoff({
        balanceCents: 100_000_000,
        monthlyRate: 0.0001,
        paymentCents: 10_100,
      }),
    ).toBeNull()
  })
})

describe('compareDebtPayoff', () => {
  const base = {
    balanceCents: 1_000_000,
    monthlyRate: 0.01,
    paymentCents: 50_000,
    thisMonth: '2026-12',
  }

  it('shows how much interest and how many months the extra saves', () => {
    const result = compareDebtPayoff({ ...base, extraCents: 50_000 })
    if (result.kind !== 'ok') throw new Error(result.kind)
    // R$ 10.000 a 1% a.m.: R$ 500 por mês leva 23 meses; R$ 1.000, 11.
    expect(result.normal).toMatchObject({ months: 23, endsOn: '2028-11' })
    expect(result.faster).toMatchObject({ months: 11, endsOn: '2027-11' })
    expect(result.monthsSaved).toBe(result.normal.months - result.faster.months)
    expect(result.savedInterestCents).toBe(
      result.normal.interestCents - result.faster.interestCents,
    )
    expect(result.savedInterestCents).toBeGreaterThan(0)
  })

  it('ends the month count from this month', () => {
    const result = compareDebtPayoff({
      balanceCents: 100_000,
      monthlyRate: 0,
      paymentCents: 30_000,
      extraCents: 20_000,
      thisMonth: '2026-12',
    })
    if (result.kind !== 'ok') throw new Error(result.kind)
    expect(result.normal).toEqual({
      months: 4,
      interestCents: 0,
      endsOn: '2027-04',
    })
    expect(result.faster).toEqual({
      months: 2,
      interestCents: 0,
      endsOn: '2027-02',
    })
  })

  it('warns when the payment does not cover the interest', () => {
    expect(
      compareDebtPayoff({ ...base, paymentCents: 5_000, extraCents: 0 }),
    ).toEqual({ kind: 'payment-below-interest' })
  })

  it('saves nothing without an extra', () => {
    const result = compareDebtPayoff({ ...base, extraCents: 0 })
    if (result.kind !== 'ok') throw new Error(result.kind)
    expect(result.faster).toEqual(result.normal)
    expect(result).toMatchObject({ savedInterestCents: 0, monthsSaved: 0 })
  })
})
