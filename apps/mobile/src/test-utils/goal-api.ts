import { monthAfter, todayInSaoPaulo } from '@myfinances/core'
import type {
  GoalDetail,
  GoalSources,
  SavingsGoal,
} from '@myfinances/core/http/goals'

import { jsonResponse, withFetch } from './auth-app'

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

type Answer = () => Response

/**
 * Stubs the goal routes. `answers` overrides one route by "METHOD /path".
 * Every request is kept with its method and JSON body.
 */
export function stubGoalsApi({
  goals = [goalFixture()],
  freeSurplusCents = 20_000 as number | null,
  detail,
  answers = {},
}: {
  goals?: SavingsGoal[]
  freeSurplusCents?: number | null
  detail?: GoalDetail
  answers?: Record<string, Answer>
} = {}) {
  const methods: string[] = []
  const stub = withFetch((path, _search, method) => {
    methods.push(method)
    const answer = answers[`${method} ${path}`]
    if (answer) return answer()
    if (method === 'GET' && path === '/goals')
      return jsonResponse(200, { goals, freeSurplusCents })
    if (method === 'GET' && path === '/goal-sources')
      return jsonResponse(200, sourcesFixture)
    if (method === 'GET' && path.startsWith('/goals/') && detail)
      return jsonResponse(200, detail)
    if (method === 'POST' && path === '/goals')
      return jsonResponse(201, { id: 'new-goal' })
    if (method === 'POST' && path.endsWith('/contributions'))
      return jsonResponse(201, { id: 'c-new' })
    if (method === 'PATCH' || method === 'DELETE')
      return new Response(null, { status: 204 })
    return jsonResponse(404, { message: 'not stubbed' })
  })
  return {
    requests: () =>
      stub.calls.map((call, index) => ({ method: methods[index], ...call })),
  }
}
