import { describe, expect, it } from 'vitest'

import { EMPTY_PROFILE_ANSWERS, type ProfileAnswers } from './onboarding'
import {
  EMPTY_DEPENDENT_FORM,
  profileFormSchema,
  toProfileForm,
  toStepUpdate,
} from './onboarding-form'

const full: ProfileAnswers = {
  ...EMPTY_PROFILE_ANSWERS,
  incomeType: 'SELF_EMPLOYED',
  incomeVaries: true,
  maritalStatus: 'PARTNERED',
  billSplit: 'PROPORTIONAL',
  dependents: [
    {
      name: 'Mateus',
      kind: 'CHILD',
      birthYear: 2022,
      monthlyCostCents: 185_000,
    },
  ],
  supportsSomeone: true,
  supportWho: 'mãe',
  supportMonthlyCents: 60_000,
  supportPayment: 'CASH',
  mainGoal: 'Quitar o carro',
  mainGoalDeadline: '2027-12',
  adviceStyle: 'DIRECT',
  worry: 'dívida',
}

const issues = (form: unknown) => {
  const result = profileFormSchema.safeParse(form)
  return result.success ? [] : result.error.issues.map((i) => i.message)
}

describe('toProfileForm and toStepUpdate', () => {
  it('round-trips every step', () => {
    const form = toProfileForm(full)
    expect(form.supportMonthly).toBe('600,00')
    expect(form.dependents[0]).toEqual({
      name: 'Mateus',
      kind: 'CHILD',
      birthYear: '2022',
      monthlyCost: '1850,00',
    })
    expect(toStepUpdate(form, 'INCOME')).toEqual({
      incomeType: 'SELF_EMPLOYED',
      incomeVaries: true,
    })
    expect(toStepUpdate(form, 'FAMILY')).toEqual({
      maritalStatus: 'PARTNERED',
      billSplit: 'PROPORTIONAL',
      dependents: full.dependents,
    })
    expect(toStepUpdate(form, 'SUPPORT')).toEqual({
      supportsSomeone: true,
      supportWho: 'mãe',
      supportMonthlyCents: 60_000,
      supportPayment: 'CASH',
    })
    expect(toStepUpdate(form, 'DREAMS')).toEqual({
      mainGoal: 'Quitar o carro',
      mainGoalDeadline: '2027-12',
    })
    expect(toStepUpdate(form, 'GUIDANCE')).toEqual({
      adviceStyle: 'DIRECT',
      worry: 'dívida',
    })
  })

  it('sends only the visible questions of the step, blanks as null', () => {
    const form = {
      ...toProfileForm(EMPTY_PROFILE_ANSWERS),
      incomeType: 'CLT' as const,
      incomeVaries: 'yes' as const,
    }
    expect(toStepUpdate(form, 'INCOME')).toEqual({ incomeType: 'CLT' })
    expect(
      toStepUpdate(toProfileForm(EMPTY_PROFILE_ANSWERS), 'DREAMS'),
    ).toEqual({
      mainGoal: null,
      mainGoalDeadline: null,
    })
  })

  it('starts a new dependent as a child with blank fields', () => {
    expect(EMPTY_DEPENDENT_FORM).toEqual({
      name: '',
      kind: 'CHILD',
      birthYear: '',
      monthlyCost: '',
    })
  })
})

describe('profileFormSchema', () => {
  const blank = toProfileForm(EMPTY_PROFILE_ANSWERS)

  it('accepts an empty form', () => {
    expect(issues(blank)).toEqual([])
  })

  it.each([
    [{ mainGoal: 'a'.repeat(281) }, 'Use até 280 caracteres.'],
    [{ worry: 'a'.repeat(501) }, 'Use até 500 caracteres.'],
    [{ supportWho: 'a'.repeat(81) }, 'Use até 80 caracteres.'],
    [{ supportMonthly: 'abc' }, 'Valor inválido.'],
    [{ mainGoalDeadline: '2026-13' }, 'Mês inválido.'],
    [
      { dependents: [{ ...EMPTY_DEPENDENT_FORM, birthYear: '1899' }] },
      'Ano de nascimento inválido.',
    ],
    [
      { dependents: [{ ...EMPTY_DEPENDENT_FORM, monthlyCost: '0' }] },
      'Valor inválido.',
    ],
    [
      { dependents: [{ ...EMPTY_DEPENDENT_FORM, name: 'a'.repeat(61) }] },
      'Use até 60 caracteres.',
    ],
    [
      { dependents: Array(21).fill(EMPTY_DEPENDENT_FORM) },
      'Informe de 0 a 20 dependentes.',
    ],
  ])('rejects %j', (over, message) => {
    expect(issues({ ...blank, ...over })).toContain(message)
  })
})
