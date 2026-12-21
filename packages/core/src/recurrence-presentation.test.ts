import { describe, expect, it } from 'vitest'

import type { Recurrence } from './http/recurrences'
import {
  recurrenceRuleText,
  recurrenceSourceText,
  recurrenceStatusText,
  shortMonth,
} from './recurrence-presentation'

const base = {
  dayRule: 'DAY_OF_MONTH',
  dayValue: 5,
  payrollDeduction: false,
  payrollSource: null,
  account: null,
} as Pick<
  Recurrence,
  'dayRule' | 'dayValue' | 'payrollDeduction' | 'payrollSource' | 'account'
>

describe('shortMonth', () => {
  it('abbreviates YYYY-MM', () => {
    expect(shortMonth('2027-06')).toBe('jun/27')
  })
})

describe('recurrenceRuleText', () => {
  it('describes day of month and business day rules', () => {
    expect(recurrenceRuleText(base)).toBe('Todo dia 5')
    expect(
      recurrenceRuleText({ ...base, dayRule: 'NTH_BUSINESS_DAY', dayValue: 5 }),
    ).toBe('5º dia útil')
  })
})

describe('recurrenceSourceText', () => {
  it('uses the account, any account or the payroll source', () => {
    expect(
      recurrenceSourceText({
        ...base,
        account: { name: 'Nubank', type: 'BANK' },
      }),
    ).toBe('Nubank')
    expect(recurrenceSourceText(base)).toBe('Qualquer conta')
    expect(recurrenceSourceText({ ...base, payrollDeduction: true })).toBe(
      'Descontado em folha',
    )
    expect(
      recurrenceSourceText({
        ...base,
        payrollDeduction: true,
        payrollSource: { id: 's', description: 'Salário' },
      }),
    ).toBe('Descontado em folha (Salário)')
  })
})

describe('recurrenceStatusText', () => {
  it('words paid, due and late by direction', () => {
    expect(
      recurrenceStatusText(
        { state: 'PAID', date: '2026-12-05', days: 0 },
        'OUT',
      ),
    ).toBe('pago 05/12')
    expect(
      recurrenceStatusText(
        { state: 'PAID', date: '2026-12-05', days: 0 },
        'IN',
      ),
    ).toBe('recebido 05/12')
    expect(
      recurrenceStatusText(
        { state: 'DUE', date: '2026-12-21', days: 0 },
        'OUT',
      ),
    ).toBe('vence hoje')
    expect(
      recurrenceStatusText({ state: 'DUE', date: '2026-12-22', days: 1 }, 'IN'),
    ).toBe('previsto amanhã')
    expect(
      recurrenceStatusText(
        { state: 'DUE', date: '2026-12-24', days: 3 },
        'OUT',
      ),
    ).toBe('vence em 3 dias')
    expect(
      recurrenceStatusText(
        { state: 'LATE', date: '2026-12-20', days: 1 },
        'OUT',
      ),
    ).toBe('atrasado 1 dia')
    expect(
      recurrenceStatusText(
        { state: 'LATE', date: '2026-12-18', days: 3 },
        'IN',
      ),
    ).toBe('não recebido há 3 dias')
  })
})
