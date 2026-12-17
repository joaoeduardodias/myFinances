import { describe, expect, it } from 'vitest'

import type { AnalysisMonth, CategoryTotal } from './annual-analysis'
import { budgetSplit, compareCategories, healthScore, spentOf } from './health-report'

const full = {
  incomeCents: 1_000_000,
  spentCents: 700_000,
  debtInstallmentsCents: 100_000,
  limits: [{ limitCents: 50_000, spentCents: 40_000 }],
  reserveCents: 600_000,
  essentialMedianCents: 100_000,
  reserveTargetMonths: 6,
}

function part(result: ReturnType<typeof healthScore>, key: string) {
  const found = result.parts.find((p) => p.key === key)
  if (!found) throw new Error(`missing part ${key}`)
  return found
}

describe('healthScore', () => {
  it('gives 100 when every part is at its best', () => {
    const result = healthScore(full)
    expect(result.total).toBe(100)
    expect(result.parts.map((p) => p.points)).toEqual([25, 25, 25, 25])
  })

  it('scores each part linearly between its extremes', () => {
    const result = healthScore({
      incomeCents: 1_000_000,
      spentCents: 900_000,
      debtInstallmentsCents: 275_000,
      limits: [
        { limitCents: 100, spentCents: 100 },
        { limitCents: 100, spentCents: 50 },
        { limitCents: 100, spentCents: 0 },
        { limitCents: 100, spentCents: 101 },
      ],
      reserveCents: 300_000,
      essentialMedianCents: 100_000,
      reserveTargetMonths: 6,
    })
    expect(part(result, 'SURPLUS')).toMatchObject({ points: 12.5, ratio: 0.1, missing: null, asOfToday: false })
    expect(part(result, 'DEBTS')).toMatchObject({ points: 12.5, ratio: 0.275, asOfToday: true })
    expect(part(result, 'LIMITS')).toMatchObject({ points: 18.8, ratio: 0.75 })
    expect(part(result, 'RESERVE')).toMatchObject({ points: 12.5, ratio: 3, asOfToday: true })
    expect(result.total).toBe(Math.round(((12.5 + 12.5 + 18.75 + 12.5) / 100) * 100))
  })

  it('measures the reserve against a 3-month target', () => {
    const result = healthScore({ ...full, reserveCents: 300_000, reserveTargetMonths: 3 })
    expect(part(result, 'RESERVE').points).toBe(25)
  })

  it('measures the reserve against a 12-month target', () => {
    const result = healthScore({ ...full, reserveCents: 600_000, reserveTargetMonths: 12 })
    expect(part(result, 'RESERVE').points).toBe(12.5)
  })

  it('never gives negative points to a negative surplus or reserve', () => {
    const result = healthScore({ ...full, spentCents: 1_500_000, reserveCents: -50_000 })
    expect(part(result, 'SURPLUS').points).toBe(0)
    expect(part(result, 'RESERVE').points).toBe(0)
    expect(part(result, 'RESERVE').ratio).toBe(0)
  })

  it('gives zero to debts at or above 40% of income', () => {
    expect(part(healthScore({ ...full, debtInstallmentsCents: 500_000 }), 'DEBTS').points).toBe(0)
  })

  it('drops surplus and debts without income and scales the total to the rest', () => {
    const result = healthScore({ ...full, incomeCents: 0, reserveCents: 300_000 })
    expect(part(result, 'SURPLUS')).toMatchObject({ points: null, ratio: null, missing: 'NO_INCOME' })
    expect(part(result, 'DEBTS')).toMatchObject({ points: null, missing: 'NO_INCOME' })
    expect(result.total).toBe(75)
  })

  it('marks limits as missing when there is no active limit', () => {
    expect(part(healthScore({ ...full, limits: [] }), 'LIMITS')).toMatchObject({ points: null, missing: 'NO_LIMITS' })
  })

  it('marks reserve as missing without essential spending', () => {
    expect(part(healthScore({ ...full, essentialMedianCents: 0 }), 'RESERVE')).toMatchObject({
      points: null,
      missing: 'NO_ESSENTIAL',
    })
  })

  it('has no total when no part can be computed', () => {
    const result = healthScore({ ...full, incomeCents: 0, limits: [], essentialMedianCents: 0 })
    expect(result.total).toBeNull()
  })
})

const totals: Omit<AnalysisMonth, 'month'> = {
  incomeCents: 10_000,
  essentialCents: 4_000,
  debtCents: 500,
  emergencyCents: 500,
  avoidableCents: 2_000,
  unclassifiedCents: 300,
  investedCents: 1_000,
}

describe('spentOf', () => {
  it('sums the five spending groups, not the invested amount', () => {
    expect(spentOf(totals)).toBe(7_300)
  })
})

describe('budgetSplit', () => {
  it('splits income into needs, wants and future', () => {
    expect(budgetSplit(totals)).toEqual({
      incomeCents: 10_000,
      needsCents: 5_000,
      wantsCents: 2_000,
      futureCents: 2_700,
      unclassifiedCents: 300,
    })
  })

  it('never has a negative future when spending passes income', () => {
    expect(budgetSplit({ ...totals, avoidableCents: 9_000 }).futureCents).toBe(0)
  })
})

function cat(category: string | null, totalCents: number): CategoryTotal {
  return { category, group: 'essential', totalCents, averageCents: totalCents, count: 1 }
}

describe('compareCategories', () => {
  const current = [cat('Mercado', 900), cat('Lazer', 100), cat('Casa', 800), cat('Saúde', 300), cat('Pets', 200), cat('Carro', 500)]

  it('keeps the five biggest with the previous month value', () => {
    const result = compareCategories(current, [cat('Mercado', 800), cat('Casa', 1_000)])
    expect(result.map((c) => c.category)).toEqual(['Mercado', 'Casa', 'Carro', 'Saúde', 'Pets'])
    expect(result[0]).toEqual({ category: 'Mercado', group: 'essential', totalCents: 900, previousCents: 800 })
    expect(result[2]?.previousCents).toBe(0)
  })

  it('has no previous value when the previous month is unknown', () => {
    expect(compareCategories(current, null).every((c) => c.previousCents === null)).toBe(true)
  })
})
