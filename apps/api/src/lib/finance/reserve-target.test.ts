import { describe, expect, it } from 'vitest'

import { reserveAmount, reserveTargetMonths } from './reserve-target'

const none = { activities: null, household: null, dependentsCount: null }

describe('reserveTargetMonths', () => {
  it('defaults to 6 months without answers', () => {
    expect(reserveTargetMonths(none)).toEqual({ months: 6, reasons: ['DEFAULT'] })
  })

  it('stays at 6 with only investments or rentals', () => {
    expect(reserveTargetMonths({ ...none, activities: ['INVESTMENTS', 'RENTALS'] })).toEqual({
      months: 6,
      reasons: ['DEFAULT'],
    })
  })

  it.each([['FREELANCE'], ['OWN_BUSINESS']] as const)('goes to 12 with %s (variable income)', (activity) => {
    expect(reserveTargetMonths({ ...none, activities: ['INVESTMENTS', activity] })).toEqual({
      months: 12,
      reasons: ['VARIABLE_INCOME'],
    })
  })

  it('adds a month per dependent and one for supporting family', () => {
    expect(reserveTargetMonths({ activities: [], household: 'SUPPORTS_FAMILY', dependentsCount: 2 })).toEqual({
      months: 9,
      reasons: ['DEFAULT', 'DEPENDENTS', 'SUPPORTS_FAMILY'],
    })
  })

  it('does not add for a partner sharing the bills', () => {
    expect(reserveTargetMonths({ ...none, household: 'PARTNER_SHARED_BILLS', dependentsCount: 0 }).months).toBe(6)
  })

  it('caps at 12', () => {
    expect(reserveTargetMonths({ activities: ['FREELANCE'], household: 'SUPPORTS_FAMILY', dependentsCount: 3 })).toEqual({
      months: 12,
      reasons: ['VARIABLE_INCOME', 'DEPENDENTS', 'SUPPORTS_FAMILY'],
    })
  })
})

describe('reserveAmount', () => {
  it('uses the essential median when there is spending data', () => {
    expect(reserveAmount({ months: 6, essentialMedianCents: 600_000, estimatedIncomeCents: 1_035_000 })).toEqual({
      targetCents: 3_600_000,
      estimated: false,
    })
  })

  it('estimates from the income without spending data', () => {
    expect(reserveAmount({ months: 6, essentialMedianCents: 0, estimatedIncomeCents: 1_035_000 })).toEqual({
      targetCents: 6_210_000,
      estimated: true,
    })
  })

  it('has no amount without spending data nor income', () => {
    expect(reserveAmount({ months: 6, essentialMedianCents: 0, estimatedIncomeCents: null })).toEqual({
      targetCents: null,
      estimated: false,
    })
  })
})
