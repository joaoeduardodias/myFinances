import { describe, expect, it } from 'vitest'

import {
  goalHistoryPoints,
  goalPace,
  goalProjectionPoints,
  goalScenarios,
  goalTerm,
  homeGoals,
  monthsToTarget,
  pickOptimization,
  projectedBalance,
  requiredMonthly,
} from './goals'
import type { SavingsGoal } from './http/goals'

function goal(extra: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: 'g1',
    name: 'Viagem',
    category: 'TRAVEL',
    targetCents: 120_000,
    deadlineMonth: null,
    monthlyCents: 10_000,
    annualRate: null,
    mode: 'MANUAL',
    status: 'ACTIVE',
    completedAt: null,
    savedCents: 0,
    investedCents: null,
    sourcesMissing: false,
    sources: [],
    ...extra,
  }
}

describe('monthsToTarget', () => {
  it('is zero when the target was already reached', () => {
    expect(
      monthsToTarget({
        savedCents: 5,
        targetCents: 5,
        monthlyCents: 0,
        annualRate: null,
      }),
    ).toBe(0)
  })

  it('without interest is the remaining amount over the deposit, rounded up', () => {
    expect(
      monthsToTarget({
        savedCents: 20_000,
        targetCents: 120_000,
        monthlyCents: 30_000,
        annualRate: null,
      }),
    ).toBe(4)
  })

  it('interest gets there sooner', () => {
    const plain = monthsToTarget({
      savedCents: 0,
      targetCents: 3_200_000,
      monthlyCents: 95_000,
      annualRate: null,
    })
    const withRate = monthsToTarget({
      savedCents: 0,
      targetCents: 3_200_000,
      monthlyCents: 95_000,
      annualRate: 0.1268,
    })
    expect(plain).toBe(34)
    expect(withRate).not.toBeNull()
    expect(withRate as number).toBeLessThan(34)
  })

  it('is null past 600 months or with no deposit and no interest', () => {
    expect(
      monthsToTarget({
        savedCents: 0,
        targetCents: 1_000_000,
        monthlyCents: 1,
        annualRate: null,
      }),
    ).toBeNull()
    expect(
      monthsToTarget({
        savedCents: 0,
        targetCents: 1_000,
        monthlyCents: 0,
        annualRate: null,
      }),
    ).toBeNull()
  })
})

describe('requiredMonthly', () => {
  it('splits what is missing over the months without interest, rounding up', () => {
    expect(
      requiredMonthly({
        savedCents: 0,
        targetCents: 100_000,
        annualRate: null,
        months: 3,
      }),
    ).toBe(33_334)
  })

  it('asks for everything missing when the deadline is this month or past', () => {
    expect(
      requiredMonthly({
        savedCents: 10_000,
        targetCents: 100_000,
        annualRate: 0.1,
        months: 0,
      }),
    ).toBe(90_000)
  })

  it('asks for less with interest and the result reaches the target', () => {
    const monthly = requiredMonthly({
      savedCents: 0,
      targetCents: 3_200_000,
      annualRate: 0.1268,
      months: 24,
    })
    expect(monthly).toBeLessThan(Math.ceil(3_200_000 / 24))
    expect(
      projectedBalance({
        savedCents: 0,
        monthlyCents: monthly,
        annualRate: 0.1268,
        months: 24,
      }),
    ).toBeGreaterThanOrEqual(3_200_000)
  })

  it('is zero when the saved amount already gets there', () => {
    expect(
      requiredMonthly({
        savedCents: 200_000,
        targetCents: 100_000,
        annualRate: null,
        months: 5,
      }),
    ).toBe(0)
  })
})

describe('goalPace', () => {
  it('has no deadline', () => {
    expect(goalPace(goal(), '2026-12')).toBe('NO_DEADLINE')
  })

  it('is on track when arrival is by the deadline', () => {
    expect(goalPace(goal({ deadlineMonth: '2027-12' }), '2026-12')).toBe(
      'ON_TRACK',
    )
  })

  it('is behind when arrival passes the deadline or never comes', () => {
    expect(goalPace(goal({ deadlineMonth: '2027-06' }), '2026-12')).toBe(
      'BEHIND',
    )
    expect(
      goalPace(goal({ deadlineMonth: '2027-06', monthlyCents: 0 }), '2026-12'),
    ).toBe('BEHIND')
  })
})

describe('goalScenarios', () => {
  it('without deadline offers the current pace and the free surplus', () => {
    const scenarios = goalScenarios(goal(), '2026-12', 20_000)
    expect(scenarios.map((s) => s.key)).toEqual(['A', 'C'])
    expect(scenarios[0]).toMatchObject({
      monthlyCents: 10_000,
      monthsLeft: 12,
      arrivalMonth: '2027-12',
      interestCents: 0,
    })
    expect(scenarios[1]).toMatchObject({
      monthlyCents: 30_000,
      monthsLeft: 4,
      arrivalMonth: '2027-04',
    })
  })

  it('without free surplus offers the current pace and the one that meets the deadline', () => {
    const scenarios = goalScenarios(
      goal({ deadlineMonth: '2027-06' }),
      '2026-12',
      null,
    )
    expect(scenarios.map((s) => s.key)).toEqual(['A', 'B'])
    expect(scenarios[1]).toMatchObject({
      monthlyCents: 20_000,
      monthsLeft: 6,
      arrivalMonth: '2027-06',
    })
  })

  it('skips B when it equals the current pace', () => {
    const scenarios = goalScenarios(
      goal({ deadlineMonth: '2027-12' }),
      '2026-12',
      0,
    )
    expect(scenarios.map((s) => s.key)).toEqual(['A'])
  })

  it('reports no arrival when the pace never gets there', () => {
    const [a] = goalScenarios(goal({ monthlyCents: 0 }), '2026-12', null)
    expect(a).toMatchObject({
      monthsLeft: null,
      arrivalMonth: null,
      interestCents: null,
    })
  })
})

describe('pickOptimization', () => {
  const behindSoon = goal({ id: 'soon', deadlineMonth: '2027-06' })
  const behindLater = goal({ id: 'later', deadlineMonth: '2027-09' })

  it('suggests the behind goal with the nearest deadline, limited to the free surplus', () => {
    expect(
      pickOptimization([behindLater, behindSoon], '2026-12', 4_000),
    ).toEqual({ goalId: 'soon', extraCents: 4_000 })
    expect(pickOptimization([behindSoon], '2026-12', 50_000)).toEqual({
      goalId: 'soon',
      extraCents: 10_000,
    })
  })

  it('suggests nothing without free surplus or a behind goal', () => {
    expect(pickOptimization([behindSoon], '2026-12', 0)).toBeNull()
    expect(pickOptimization([behindSoon], '2026-12', null)).toBeNull()
    expect(
      pickOptimization([goal({ deadlineMonth: '2030-01' })], '2026-12', 50_000),
    ).toBeNull()
    expect(
      pickOptimization(
        [goal({ deadlineMonth: '2027-06', status: 'PAUSED' })],
        '2026-12',
        50_000,
      ),
    ).toBeNull()
  })
})

describe('goalTerm', () => {
  it.each([
    ['2027-12', 'SHORT'],
    ['2028-01', 'MEDIUM'],
    ['2029-12', 'MEDIUM'],
    ['2030-01', 'LONG'],
  ])('deadline %s from 2026-12 is %s', (deadlineMonth, term) => {
    expect(goalTerm(goal({ deadlineMonth }), '2026-12')).toBe(term)
  })

  it('has no term without deadline', () => {
    expect(goalTerm(goal(), '2026-12')).toBeNull()
  })
})

describe('homeGoals', () => {
  it('takes active goals by nearest deadline, the ones without deadline last', () => {
    const goals = [
      goal({ id: 'none' }),
      goal({ id: 'late', deadlineMonth: '2029-01' }),
      goal({ id: 'paused', deadlineMonth: '2027-01', status: 'PAUSED' }),
      goal({ id: 'soon', deadlineMonth: '2027-03' }),
      goal({ id: 'mid', deadlineMonth: '2028-01' }),
    ]
    expect(homeGoals(goals).map((g) => g.id)).toEqual(['soon', 'mid', 'late'])
  })
})

describe('goalHistoryPoints', () => {
  it('a manual goal accumulates deposits minus withdrawals by month', () => {
    const points = goalHistoryPoints({
      goal: goal({ mode: 'MANUAL' }),
      contributions: [
        {
          id: 'a',
          kind: 'DEPOSIT',
          amountCents: 10_000,
          date: '2026-10-05',
          note: null,
        },
        {
          id: 'b',
          kind: 'DEPOSIT',
          amountCents: 5_000,
          date: '2026-12-01',
          note: null,
        },
        {
          id: 'c',
          kind: 'WITHDRAWAL',
          amountCents: 2_000,
          date: '2026-12-20',
          note: null,
        },
        {
          id: 'd',
          kind: 'DEPOSIT',
          amountCents: 1_000,
          date: '2026-10-30',
          note: null,
        },
      ],
      snapshots: [{ month: '2026-11', savedCents: 999 }],
    })
    expect(points).toEqual([
      { month: '2026-10', savedCents: 11_000 },
      { month: '2026-12', savedCents: 14_000 },
    ])
  })

  it('a linked goal uses the monthly snapshots', () => {
    const snapshots = [
      { month: '2026-11', savedCents: 40_000 },
      { month: '2026-12', savedCents: 48_600 },
    ]
    expect(
      goalHistoryPoints({
        goal: goal({ mode: 'LINKED' }),
        contributions: [],
        snapshots,
      }),
    ).toEqual(snapshots)
  })
})

describe('goalProjectionPoints', () => {
  it('projects month by month until the target', () => {
    const points = goalProjectionPoints(
      goal({
        savedCents: 0,
        targetCents: 30_000,
        monthlyCents: 10_000,
        annualRate: null,
      }),
      '2026-12',
    )
    expect(points).toEqual([
      { month: '2026-12', savedCents: 0 },
      { month: '2027-01', savedCents: 10_000 },
      { month: '2027-02', savedCents: 20_000 },
      { month: '2027-03', savedCents: 30_000 },
    ])
  })

  it('stops at 60 months when the target is never reached', () => {
    const points = goalProjectionPoints(
      goal({
        savedCents: 0,
        targetCents: 10_000_000,
        monthlyCents: 0,
        annualRate: null,
      }),
      '2026-12',
    )
    expect(points).toHaveLength(61)
    expect(points[points.length - 1]).toEqual({
      month: '2031-12',
      savedCents: 0,
    })
  })
})
