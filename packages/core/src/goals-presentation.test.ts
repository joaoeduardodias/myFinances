import { describe, expect, it } from 'vitest'

import {
  arrivalText,
  GOAL_CATEGORY_LABELS,
  GOAL_PACE_LABELS,
  goalOriginText,
  goalProgressPercent,
  SOURCES_MISSING_TEXT,
  viabilityText,
} from './goals-presentation'
import type { SavingsGoal } from './http/goals'

const base: SavingsGoal = {
  id: 'g1',
  name: 'Viagem',
  category: 'TRAVEL',
  targetCents: 100_000,
  deadlineMonth: null,
  monthlyCents: 0,
  annualRate: null,
  mode: 'MANUAL',
  status: 'ACTIVE',
  completedAt: null,
  savedCents: 40_500,
  investedCents: null,
  sourcesMissing: false,
  sources: [],
}

describe('goals presentation', () => {
  it('labels categories and pace in Portuguese', () => {
    expect(GOAL_CATEGORY_LABELS.TRAVEL).toBe('Viagens & Lazer')
    expect(GOAL_CATEGORY_LABELS.ASSETS).toBe('Bens & Veículo')
    expect(GOAL_PACE_LABELS.BEHIND).toBe('Precisa de ajuste')
  })

  it('tells where the money comes from', () => {
    expect(goalOriginText(base)).toBe('À mão')
    expect(
      goalOriginText({
        ...base,
        mode: 'LINKED',
        sources: [
          { kind: 'INVESTMENT', id: 'i', name: 'CDB Nubank', balanceCents: 1 },
          { kind: 'ACCOUNT', id: 'a', name: 'Poupança', balanceCents: 1 },
        ],
      }),
    ).toBe('CDB Nubank · Poupança')
    expect(
      goalOriginText({ ...base, mode: 'LINKED', sourcesMissing: true }),
    ).toBe(SOURCES_MISSING_TEXT)
  })

  it('progress percent has one decimal and caps at 100', () => {
    expect(goalProgressPercent(base)).toBe(40.5)
    expect(goalProgressPercent({ ...base, savedCents: 200_000 })).toBe(100)
  })

  it('arrival text', () => {
    expect(arrivalText(null, '2026-12')).toBe('Não chega nesse ritmo')
    expect(arrivalText(0, '2026-12')).toBe('Meta alcançada')
    expect(arrivalText(1, '2026-12')).toBe('jan/2027 (1 mês)')
    expect(arrivalText(26, '2026-12')).toBe('fev/2029 (26 meses)')
  })

  it('viability rounds the share of the free surplus', () => {
    expect(viabilityText(95_000, 158_000)).toBe(
      'Esse aporte usa 60% da sua sobra livre.',
    )
    expect(viabilityText(95_000, 0)).toBe(
      'Sua sobra livre já está toda planejada em outras metas.',
    )
    expect(viabilityText(95_000, null)).toBeNull()
  })
})
