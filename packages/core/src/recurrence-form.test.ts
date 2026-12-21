import { describe, expect, it } from 'vitest'

import type { Recurrence } from './http/recurrences'
import {
  canBePayroll,
  changedRecurrenceFields,
  defaultPayrollSource,
  isPayroll,
  RECURRENCE_KIND_LABELS,
  type RecurrenceFormValues,
  recurrenceCreateInput,
  recurrenceFormSchema,
  recurrenceToFormValues,
} from './recurrence-form'

const baseValues: RecurrenceFormValues = {
  kind: 'MONTHLY',
  description: 'Aluguel',
  accountId: '',
  direction: 'OUT',
  amount: '1500,00',
  dayRule: 'DAY_OF_MONTH',
  dayValue: '10',
  policy: 'ANTICIPATE',
  remaining: '',
  payroll: false,
  payrollSourceId: '',
}

function recurrence(over: Partial<Recurrence> = {}): Recurrence {
  return {
    id: 'r1',
    accountId: null,
    kind: 'MONTHLY',
    description: 'Aluguel',
    direction: 'OUT',
    expectedAmountCents: -150000,
    dayRule: 'DAY_OF_MONTH',
    dayValue: 10,
    nonBusinessDayPolicy: 'ANTICIPATE',
    status: 'CONFIRMED',
    remainingInstallments: null,
    payrollDeduction: false,
    payrollSourceId: null,
    payrollSource: null,
    account: null,
    paidOff: false,
    monthStatus: null,
    linkedCount: 0,
    lastLinkedDate: null,
    loan: null,
    ...over,
  }
}

function messages(values: RecurrenceFormValues) {
  const result = recurrenceFormSchema.safeParse(values)
  return result.success ? [] : result.error.issues.map((i) => i.message)
}

describe('recurrenceFormSchema', () => {
  it('accepts a monthly recurrence', () => {
    expect(messages(baseValues)).toEqual([])
  })

  it('requires description and a valid amount', () => {
    expect(messages({ ...baseValues, description: ' ', amount: 'x' })).toEqual([
      'Descrição obrigatória',
      'Informe um valor válido',
    ])
  })

  it('limits the business day to 23', () => {
    expect(
      messages({ ...baseValues, dayRule: 'NTH_BUSINESS_DAY', dayValue: '24' }),
    ).toEqual(['Informe um dia de 1 a 23'])
  })

  it('limits the day of month to 31', () => {
    expect(messages({ ...baseValues, dayValue: '32' })).toEqual([
      'Informe um dia de 1 a 31',
    ])
  })

  it('limits loan installments to 600', () => {
    expect(messages({ ...baseValues, kind: 'LOAN', remaining: '601' })).toEqual(
      ['Informe de 1 a 600 parcelas'],
    )
    expect(messages({ ...baseValues, kind: 'LOAN', remaining: '600' })).toEqual(
      [],
    )
  })

  it('accepts an empty day when payroll follows a chosen income', () => {
    expect(
      messages({
        ...baseValues,
        payroll: true,
        payrollSourceId: 'salary',
        dayValue: '',
      }),
    ).toEqual([])
    expect(
      messages({ ...baseValues, payroll: true, dayValue: '' }),
    ).toHaveLength(1)
  })
})

describe('payroll helpers', () => {
  it('only outgoing non-external recurrences can be payroll', () => {
    expect(canBePayroll({ kind: 'LOAN', direction: 'OUT' })).toBe(true)
    expect(canBePayroll({ kind: 'EXTERNAL', direction: 'OUT' })).toBe(false)
    expect(canBePayroll({ kind: 'MONTHLY', direction: 'IN' })).toBe(false)
  })

  it('isPayroll also needs the flag', () => {
    const data = { kind: 'LOAN', direction: 'OUT', payroll: false } as const
    expect(isPayroll(data)).toBe(false)
    expect(isPayroll({ ...data, payroll: true })).toBe(true)
  })

  it('has the labels of the three kinds', () => {
    expect(RECURRENCE_KIND_LABELS).toEqual({
      MONTHLY: 'Mensal',
      LOAN: 'Empréstimo',
      EXTERNAL: 'Fora da Pluggy',
    })
  })
})

describe('defaultPayrollSource', () => {
  it('picks the highest "salario" income', () => {
    const incomes = [
      recurrence({
        id: 'a',
        description: 'Freela',
        expectedAmountCents: 900000,
      }),
      recurrence({
        id: 'b',
        description: 'Salário',
        expectedAmountCents: 500000,
      }),
      recurrence({
        id: 'c',
        description: 'SALARIO 13',
        expectedAmountCents: 300000,
      }),
    ]
    expect(defaultPayrollSource(incomes)?.id).toBe('b')
  })

  it('falls back to the largest income and to undefined', () => {
    const incomes = [
      recurrence({ id: 'a', description: 'Freela', expectedAmountCents: 100 }),
      recurrence({ id: 'b', description: 'Bônus', expectedAmountCents: 200 }),
    ]
    expect(defaultPayrollSource(incomes)?.id).toBe('b')
    expect(defaultPayrollSource([])).toBeUndefined()
  })
})

describe('recurrenceToFormValues', () => {
  it('has defaults for a new recurrence', () => {
    expect(recurrenceToFormValues()).toEqual({
      ...baseValues,
      description: '',
      amount: '',
      dayValue: '',
    })
  })

  it('fills the form from a stored recurrence using the absolute amount', () => {
    expect(
      recurrenceToFormValues(
        recurrence({
          kind: 'LOAN',
          accountId: 'acc',
          expectedAmountCents: -123456,
          remainingInstallments: 12,
          payrollDeduction: true,
          payrollSourceId: 's1',
          nonBusinessDayPolicy: 'POSTPONE',
        }),
      ),
    ).toEqual({
      kind: 'LOAN',
      description: 'Aluguel',
      accountId: 'acc',
      direction: 'OUT',
      amount: '1234,56',
      dayRule: 'DAY_OF_MONTH',
      dayValue: '10',
      policy: 'POSTPONE',
      remaining: '12',
      payroll: true,
      payrollSourceId: 's1',
    })
  })
})

describe('changedRecurrenceFields', () => {
  it('sends nothing when nothing changed', () => {
    const current = recurrence({ kind: 'LOAN', remainingInstallments: 5 })
    expect(
      changedRecurrenceFields(current, {
        ...recurrenceToFormValues(current),
      }),
    ).toEqual({})
  })

  it('does not send remainingInstallments when unchanged', () => {
    const current = recurrence({ kind: 'LOAN', remainingInstallments: 5 })
    const values = { ...recurrenceToFormValues(current), description: 'Novo' }
    expect(changedRecurrenceFields(current, values)).not.toHaveProperty(
      'remainingInstallments',
    )
  })

  it('sends the new installments, kind and account when changed', () => {
    const current = recurrence({ kind: 'LOAN', remainingInstallments: 5 })
    expect(
      changedRecurrenceFields(current, {
        ...recurrenceToFormValues(current),
        remaining: '4',
        accountId: 'acc',
      }),
    ).toEqual({ accountId: 'acc', remainingInstallments: 4 })
    expect(
      changedRecurrenceFields(current, {
        ...recurrenceToFormValues(current),
        kind: 'EXTERNAL',
      }),
    ).toEqual({ kind: 'EXTERNAL' })
  })

  it('clears the account and sends payroll fields for payroll', () => {
    const current = recurrence({ accountId: 'acc' })
    expect(
      changedRecurrenceFields(current, {
        ...recurrenceToFormValues(current),
        payroll: true,
        payrollSourceId: 's1',
      }),
    ).toEqual({
      accountId: null,
      payrollDeduction: true,
      payrollSourceId: 's1',
    })
  })
})

describe('recurrenceCreateInput', () => {
  it('builds a plain monthly input', () => {
    expect(recurrenceCreateInput({ ...baseValues, accountId: 'acc' })).toEqual({
      kind: 'MONTHLY',
      accountId: 'acc',
      description: 'Aluguel',
      expectedAmountCents: 150000,
      dayRule: 'DAY_OF_MONTH',
      dayValue: 10,
      nonBusinessDayPolicy: 'ANTICIPATE',
      direction: 'OUT',
    })
  })

  it('drops the account for external recurrences', () => {
    expect(
      recurrenceCreateInput({
        ...baseValues,
        kind: 'EXTERNAL',
        accountId: 'a',
      }),
    ).not.toHaveProperty('accountId')
  })

  it('sends installments for loans', () => {
    expect(
      recurrenceCreateInput({ ...baseValues, kind: 'LOAN', remaining: '12' }),
    ).toMatchObject({ remainingInstallments: 12 })
  })

  it('follows the payroll source schedule, without account', () => {
    const source = recurrence({
      id: 'salary',
      dayRule: 'NTH_BUSINESS_DAY',
      dayValue: 5,
      nonBusinessDayPolicy: 'POSTPONE',
    })
    expect(
      recurrenceCreateInput(
        {
          ...baseValues,
          kind: 'LOAN',
          accountId: 'acc',
          payroll: true,
          payrollSourceId: 'salary',
          dayValue: '',
        },
        source,
      ),
    ).toEqual({
      kind: 'LOAN',
      description: 'Aluguel',
      expectedAmountCents: 150000,
      dayRule: 'NTH_BUSINESS_DAY',
      dayValue: 5,
      nonBusinessDayPolicy: 'POSTPONE',
      direction: 'OUT',
      payrollDeduction: true,
      payrollSourceId: 'salary',
    })
  })
})
