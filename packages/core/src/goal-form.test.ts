import { describe, expect, it } from 'vitest'

import {
  type GoalForm,
  goalFormSchema,
  goalPrefill,
  toGoalInput,
} from './goal-form'

const form: GoalForm = {
  name: ' Viagem Japão ',
  category: 'TRAVEL',
  target: '32.000,00',
  deadline: '2028-08',
  monthly: '950',
  rate: '10,65',
  mode: 'MANUAL',
  initial: '3.500',
  sources: [],
}

const issues = (values: GoalForm) => {
  const result = goalFormSchema.safeParse(values)
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((i) => [i.path.join('.'), i.message]),
      )
}

describe('goal form', () => {
  it('turns a manual form into the API payload', () => {
    expect(toGoalInput(goalFormSchema.parse(form))).toEqual({
      name: 'Viagem Japão',
      category: 'TRAVEL',
      targetCents: 3_200_000,
      deadlineMonth: '2028-08',
      monthlyCents: 95_000,
      annualRate: 0.1065,
      mode: 'MANUAL',
      initialCents: 350_000,
    })
  })

  it('a linked form sends sources and no initial amount', () => {
    const input = toGoalInput(
      goalFormSchema.parse({
        ...form,
        mode: 'LINKED',
        deadline: '',
        monthly: '',
        rate: '',
        sources: [{ investmentId: 'i1' }],
      }),
    )
    expect(input).toEqual({
      name: 'Viagem Japão',
      category: 'TRAVEL',
      targetCents: 3_200_000,
      deadlineMonth: null,
      monthlyCents: 0,
      annualRate: null,
      mode: 'LINKED',
      sources: [{ investmentId: 'i1' }],
    })
  })

  it('reports each invalid field in Portuguese', () => {
    expect(
      issues({
        ...form,
        name: '',
        target: '0',
        deadline: '2028-13',
        monthly: 'abc',
        rate: '200',
      }),
    ).toEqual({
      name: 'Informe o nome da meta.',
      target: 'Informe um valor maior que zero.',
      deadline: 'Mês inválido.',
      monthly: 'Valor inválido.',
      rate: 'Informe a taxa ao ano, de 0 a 99,99%.',
    })
    expect(issues({ ...form, mode: 'LINKED', sources: [] })).toEqual({
      sources: 'Escolha ao menos uma fonte.',
    })
  })
})

describe('goalPrefill', () => {
  it('keeps a valid name and deadline', () => {
    expect(goalPrefill('Quitar o carro', '2027-12')).toEqual({
      name: 'Quitar o carro',
      deadline: '2027-12',
    })
  })

  it('cuts the name at 60 characters and drops an invalid deadline', () => {
    expect(goalPrefill(` ${'a'.repeat(500)}`, '2026-13')).toEqual({
      name: 'a'.repeat(60),
      deadline: '',
    })
  })

  it('has nothing to fill without parameters', () => {
    expect(goalPrefill(null, undefined)).toEqual({ name: '', deadline: '' })
  })
})
