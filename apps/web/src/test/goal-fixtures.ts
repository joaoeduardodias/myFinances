import { monthAfter, todayInSaoPaulo } from '@myfinances/core'

import type { GoalSources, SavingsGoal } from '@/http/goals'

export const CURRENT_MONTH = todayInSaoPaulo().slice(0, 7)

/** A month `n` months from now, so fixtures never depend on the run date. */
export const inMonths = (n: number) => monthAfter(CURRENT_MONTH, n)

export function goalFixture(extra: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: 'g1',
    name: 'Viagem Japão',
    category: 'TRAVEL',
    targetCents: 120_000,
    deadlineMonth: null,
    monthlyCents: 10_000,
    annualRate: null,
    mode: 'MANUAL',
    status: 'ACTIVE',
    completedAt: null,
    savedCents: 48_600,
    investedCents: null,
    sourcesMissing: false,
    sources: [],
    ...extra,
  }
}

export const sourcesFixture: GoalSources = {
  investments: [
    {
      id: 'inv1',
      name: 'CDB - NU FINANCEIRA',
      institution: 'Nubank',
      issuer: 'NU FINANCEIRA',
      balanceCents: 20_270,
      investedCents: 20_000,
      rateLabel: '100% do CDI',
      dueDate: '2028-12-03',
      goalId: null,
    },
    {
      id: 'inv2',
      name: 'CDB - NU FINANCEIRA',
      institution: 'Nubank',
      issuer: 'NU FINANCEIRA',
      balanceCents: 7_003,
      investedCents: 7_000,
      rateLabel: '100% do CDI',
      dueDate: null,
      goalId: 'other-goal',
    },
  ],
  accounts: [
    { id: 'acc1', name: 'Poupança Caixa', balanceCents: 150_000, goalId: null },
  ],
}
