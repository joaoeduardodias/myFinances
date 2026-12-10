import { describe, expect, it } from 'vitest'

import type { AdvisorPack } from './pack'
import { medianSurplusCents, simulatePurchase } from './purchase'

type PackMonth = AdvisorPack['months'][number]

function month(m: string, incomeCents: number, spentCents: number, extra: Partial<PackMonth> = {}): PackMonth {
  return {
    month: m,
    incomeCents,
    otherInCents: 0,
    essentialCents: spentCents,
    avoidableCents: 0,
    emergencyCents: 0,
    debtCents: 0,
    investedCents: 0,
    unclassifiedCents: 0,
    ...extra,
  }
}

function pack(overrides: Partial<Pick<AdvisorPack, 'months' | 'historyStartMonth'>> & { availableCents?: number; noIncomeConfigured?: boolean } = {}) {
  return {
    today: '2026-12-10',
    spendable: {
      availableCents: overrides.availableCents ?? 50_000,
      perDayCents: 0,
      untilDate: '2026-12-15',
      windowEnd: '2026-12-15',
      noIncomeConfigured: overrides.noIncomeConfigured ?? false,
    },
    months: overrides.months ?? [month('2026-11', 500_000, 400_000)],
    historyStartMonth: overrides.historyStartMonth ?? null,
  }
}

describe('medianSurplusCents', () => {
  it('counts unclassified spending as spent', () => {
    expect(medianSurplusCents([month('2026-11', 500_000, 100_000, { unclassifiedCents: 50_000 })], '2026-12', null)).toBe(350_000)
  })

  it('ignores other income, which does not enter plans', () => {
    expect(medianSurplusCents([month('2026-11', 500_000, 100_000, { otherInCents: 90_000 })], '2026-12', null)).toBe(400_000)
  })

  it('uses at most 6 closed months', () => {
    const months = [
      month('2026-05', 1_000_000, 0),
      ...['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((m) => month(m, 100_000, 0)),
      month('2026-12', 900_000, 0),
    ]
    expect(medianSurplusCents(months, '2026-12', null)).toBe(100_000)
  })

  it('skips months before historyStartMonth and without income', () => {
    const months = [month('2026-08', 900_000, 0), month('2026-09', 0, 0), month('2026-10', 200_000, 0)]
    expect(medianSurplusCents(months, '2026-12', '2026-09')).toBe(200_000)
  })

  it('averages the middle two of an even count', () => {
    const months = [month('2026-09', 100_000, 0), month('2026-10', 200_000, 0), month('2026-11', 301_001, 0), month('2026-08', 50_000, 0)]
    expect(medianSurplusCents(months, '2026-12', null)).toBe(150_000)
  })

  it('is null without an eligible month', () => {
    expect(medianSurplusCents([month('2026-12', 500_000, 0)], '2026-12', null)).toBeNull()
  })
})

describe('simulatePurchase', () => {
  it('rounds the installment up', () => {
    const result = simulatePurchase(pack(), { totalCents: 100_000, installments: 3, paymentMethod: 'CARD' })
    expect(result.installmentCents).toBe(33_334)
    expect(result.spendable).toEqual({ beforeCents: 50_000, afterCents: 16_666, untilDate: '2026-12-15', noIncomeConfigured: false })
    expect(result.typicalSurplus).toEqual({ beforeCents: 100_000, afterCents: 66_666 })
  })

  it('takes the whole amount from spendable when paid in cash', () => {
    const result = simulatePurchase(pack(), { totalCents: 80_000, installments: 1, paymentMethod: 'CASH' })
    expect(result.installmentCents).toBe(80_000)
    expect(result.spendable.afterCents).toBe(-30_000)
  })

  it('gives the months needed to save the cash price', () => {
    const result = simulatePurchase(pack(), { totalCents: 320_000, installments: 10, paymentMethod: 'CARD' })
    expect(result.wait).toEqual({ months: 4, month: '2027-04' })
  })

  it('waits 0 months when spendable already covers the price', () => {
    const result = simulatePurchase(pack({ availableCents: 320_000 }), { totalCents: 320_000, installments: 10, paymentMethod: 'CARD' })
    expect(result.wait).toEqual({ months: 0, month: '2026-12' })
  })

  it('gives no wait when the typical surplus is not positive', () => {
    const result = simulatePurchase(pack({ months: [month('2026-11', 100_000, 150_000)] }), { totalCents: 60_000, installments: 1, paymentMethod: 'CASH' })
    expect(result.typicalSurplus).toEqual({ beforeCents: -50_000, afterCents: -110_000 })
    expect(result.wait).toBeNull()
  })

  it('gives no typical surplus nor wait without history', () => {
    const result = simulatePurchase(pack({ months: [] }), { totalCents: 60_000, installments: 1, paymentMethod: 'CASH' })
    expect(result.typicalSurplus).toBeNull()
    expect(result.wait).toBeNull()
  })

  it('keeps noIncomeConfigured from the pack', () => {
    const result = simulatePurchase(pack({ noIncomeConfigured: true }), { totalCents: 10_000, installments: 1, paymentMethod: 'CASH' })
    expect(result.spendable.noIncomeConfigured).toBe(true)
  })
})
