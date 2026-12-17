import type { IncomeType } from '@myfinances/core/onboarding'
import { describe, expect, it } from 'vitest'

import { reserveTargetMonths } from './reserve-target'

describe('reserveTargetMonths', () => {
  it.each<[IncomeType | null, number, string]>([
    ['PUBLIC_SERVANT', 3, 'STABLE_INCOME'],
    ['RETIRED', 3, 'STABLE_INCOME'],
    ['CLT', 6, 'SALARIED'],
    ['SELF_EMPLOYED', 12, 'VARIABLE_INCOME'],
    ['BUSINESS_OWNER', 12, 'VARIABLE_INCOME'],
    ['OTHER', 6, 'DEFAULT'],
    [null, 6, 'DEFAULT'],
  ])('%s without dependents → %s months', (incomeType, months, reason) => {
    expect(reserveTargetMonths({ incomeType, incomeVaries: null, dependents: 0 })).toEqual({
      months,
      reasons: [reason],
    })
  })

  it('uses 12 months when the income of "other" varies a lot', () => {
    expect(reserveTargetMonths({ incomeType: 'OTHER', incomeVaries: true, dependents: 0 })).toEqual({
      months: 12,
      reasons: ['VARIABLE_INCOME'],
    })
  })

  it('ignores the variation answer for salaried people', () => {
    expect(reserveTargetMonths({ incomeType: 'CLT', incomeVaries: true, dependents: 0 }).months).toBe(6)
  })

  it('adds one month per dependent', () => {
    expect(reserveTargetMonths({ incomeType: 'CLT', incomeVaries: null, dependents: 2 })).toEqual({
      months: 8,
      reasons: ['SALARIED', 'DEPENDENTS'],
    })
  })

  it.each<[IncomeType, number]>([
    ['SELF_EMPLOYED', 3],
    ['PUBLIC_SERVANT', 20],
  ])('caps %s with %s dependents at 12 months', (incomeType, dependents) => {
    expect(reserveTargetMonths({ incomeType, incomeVaries: null, dependents }).months).toBe(12)
  })
})
