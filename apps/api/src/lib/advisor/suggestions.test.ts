import { describe, expect, it } from 'vitest'

import type { AdvisorPack } from './pack'
import { suggestQuestions } from './suggestions'

function pack(over: Partial<AdvisorPack> = {}): AdvisorPack {
  return {
    today: '2026-12-10',
    spendable: { availableCents: 0, perDayCents: 0, untilDate: null, windowEnd: '2026-12-31', noIncomeConfigured: true },
    payables: [],
    categories: [],
    months: [],
    categoryHistory: [],
    limitsKept: null,
    indicators: { months: [], incomeTrend: null, risingCategories: [] },
    goals: [],
    historyStartMonth: null,
    incomeIsSalary: false,
    dependents: null,
    ...over,
  }
}

const HEALTH = 'Como está minha saúde financeira?'

describe('suggestQuestions', () => {
  it('always asks about financial health', () => {
    expect(suggestQuestions(pack())).toEqual([HEALTH])
  })

  it('asks how to cut the category most over its limit', () => {
    const categories = [
      { category: 'Mercado', spentCents: 90_000, limitCents: 80_000 },
      { category: 'Delivery', spentCents: 60_000, limitCents: 30_000 },
      { category: 'Lazer', spentCents: 10_000, limitCents: null },
    ]
    expect(suggestQuestions(pack({ categories }))[0]).toBe('Como reduzir Delivery até o fim do mês?')
  })

  it('asks the daily amount until the next income', () => {
    const spendable = { availableCents: 1, perDayCents: 1, untilDate: '2027-01-07', windowEnd: '2027-01-07', noIncomeConfigured: false }
    expect(suggestQuestions(pack({ spendable }))).toEqual(['Quanto posso gastar por dia até 07/01?', HEALTH])
  })

  it('asks why the first rising category is rising', () => {
    const indicators = { months: [], incomeTrend: null, risingCategories: ['Restaurante', 'Lazer'] }
    expect(suggestQuestions(pack({ indicators }))).toEqual(['Por que Restaurante está subindo?', HEALTH])
  })

  it('never gives more than 4, in order', () => {
    const result = suggestQuestions(
      pack({
        categories: [{ category: 'Mercado', spentCents: 90_000, limitCents: 80_000 }],
        spendable: { availableCents: 1, perDayCents: 1, untilDate: '2027-01-07', windowEnd: '2027-01-07', noIncomeConfigured: false },
        indicators: { months: [], incomeTrend: null, risingCategories: ['Restaurante'] },
      }),
    )
    expect(result).toEqual([
      'Como reduzir Mercado até o fim do mês?',
      'Quanto posso gastar por dia até 07/01?',
      'Por que Restaurante está subindo?',
      HEALTH,
    ])
  })
})
