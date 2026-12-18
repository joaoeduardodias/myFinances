import { describe, expect, it } from 'vitest'

import {
  EMPTY_ONBOARDING_ANSWERS,
  estimatedIncomeCents,
  type IncomeRange,
  incomeRangeFor,
  isStepAnswered,
  ONBOARDING_STEPS,
  OPTION_LABEL,
  toggleActivity,
} from './onboarding'

describe('ONBOARDING_STEPS', () => {
  it('has the four design steps in order', () => {
    expect(ONBOARDING_STEPS).toEqual([
      { key: 'INCOME', title: 'Quanto você ganha por mês?' },
      {
        key: 'ACTIVITIES',
        title: 'Você faz mais alguma atividade financeira?',
      },
      { key: 'FAMILY', title: 'Como é sua família hoje?' },
      { key: 'PRIORITY', title: 'Qual é a sua maior prioridade agora?' },
    ])
  })
})

describe('incomeRangeFor', () => {
  it.each<[number, IncomeRange]>([
    [1, 'UP_TO_3500'],
    [350000, 'UP_TO_3500'],
    [350001, 'FROM_3500_TO_7500'],
    [750000, 'FROM_3500_TO_7500'],
    [750001, 'FROM_7500_TO_15000'],
    [1500000, 'FROM_7500_TO_15000'],
    [1500001, 'ABOVE_15000'],
  ])('incomeRangeFor(%i) is %s', (cents, range) => {
    expect(incomeRangeFor(cents)).toBe(range)
  })
})

describe('estimatedIncomeCents', () => {
  it('uses the typed value first', () => {
    expect(
      estimatedIncomeCents({
        ...EMPTY_ONBOARDING_ANSWERS,
        monthlyIncomeCents: 1035000,
        incomeRange: 'FROM_7500_TO_15000',
      }),
    ).toBe(1035000)
  })

  it.each<[IncomeRange, number]>([
    ['UP_TO_3500', 175000],
    ['FROM_3500_TO_7500', 550000],
    ['FROM_7500_TO_15000', 1125000],
    ['ABOVE_15000', 1500000],
  ])('uses the midpoint of %s', (incomeRange, cents) => {
    expect(
      estimatedIncomeCents({ ...EMPTY_ONBOARDING_ANSWERS, incomeRange }),
    ).toBe(cents)
  })

  it('is null without income', () => {
    expect(estimatedIncomeCents(EMPTY_ONBOARDING_ANSWERS)).toBeNull()
  })
})

describe('toggleActivity', () => {
  it('NONE clears the activities', () => {
    expect(toggleActivity(['FREELANCE', 'RENTALS'], 'NONE')).toEqual([])
  })

  it('adds an activity, also after NONE', () => {
    expect(toggleActivity([], 'RENTALS')).toEqual(['RENTALS'])
    expect(toggleActivity(null, 'FREELANCE')).toEqual(['FREELANCE'])
  })

  it('removes an activity picked again', () => {
    expect(toggleActivity(['RENTALS', 'FREELANCE'], 'RENTALS')).toEqual([
      'FREELANCE',
    ])
  })
})

describe('isStepAnswered', () => {
  it('income needs a range', () => {
    expect(isStepAnswered('INCOME', EMPTY_ONBOARDING_ANSWERS)).toBe(false)
    expect(
      isStepAnswered('INCOME', {
        ...EMPTY_ONBOARDING_ANSWERS,
        incomeRange: 'UP_TO_3500',
      }),
    ).toBe(true)
  })

  it('activities are answered with an empty list', () => {
    expect(isStepAnswered('ACTIVITIES', EMPTY_ONBOARDING_ANSWERS)).toBe(false)
    expect(
      isStepAnswered('ACTIVITIES', {
        ...EMPTY_ONBOARDING_ANSWERS,
        activities: [],
      }),
    ).toBe(true)
  })

  it('family needs a household, not only dependents', () => {
    expect(
      isStepAnswered('FAMILY', {
        ...EMPTY_ONBOARDING_ANSWERS,
        dependentsCount: 2,
      }),
    ).toBe(false)
    expect(
      isStepAnswered('FAMILY', {
        ...EMPTY_ONBOARDING_ANSWERS,
        household: 'ALONE',
      }),
    ).toBe(true)
  })

  it('priority needs a priority', () => {
    expect(
      isStepAnswered('PRIORITY', {
        ...EMPTY_ONBOARDING_ANSWERS,
        mainPriority: 'INVEST',
      }),
    ).toBe(true)
  })
})

describe('OPTION_LABEL', () => {
  it('uses the design copy', () => {
    expect(OPTION_LABEL.incomeRange.FROM_7500_TO_15000).toBe(
      'De R$ 7.500 a R$ 15.000',
    )
    expect(OPTION_LABEL.activity.OWN_BUSINESS).toBe('Negócio próprio ou vendas')
    expect(OPTION_LABEL.household.SUPPORTS_FAMILY).toBe(
      'Ajudo pais ou familiares',
    )
    expect(OPTION_LABEL.mainPriority.EMERGENCY_RESERVE).toBe(
      'Montar reserva de emergência',
    )
  })
})
