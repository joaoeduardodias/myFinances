import { describe, expect, it } from 'vitest'

import {
  ageFrom,
  clearHiddenAnswers,
  EMPTY_PROFILE_ANSWERS,
  type IncomeType,
  onboardingSteps,
  type ProfileAnswers,
  type StepKey,
} from './onboarding'

const questionsOf = (answers: ProfileAnswers, step: StepKey) =>
  onboardingSteps(answers).find((s) => s.key === step)?.questions

describe('onboardingSteps', () => {
  it('always has the five steps in order, with only the income type first', () => {
    const steps = onboardingSteps(EMPTY_PROFILE_ANSWERS)
    expect(steps.map((s) => s.key)).toEqual([
      'INCOME',
      'FAMILY',
      'SUPPORT',
      'DREAMS',
      'GUIDANCE',
    ])
    expect(steps[0].questions).toEqual(['incomeType'])
    expect(steps.every((s) => s.title && s.prompt)).toBe(true)
  })

  it.each<[IncomeType, boolean]>([
    ['CLT', false],
    ['PUBLIC_SERVANT', false],
    ['RETIRED', false],
    ['SELF_EMPLOYED', true],
    ['BUSINESS_OWNER', true],
    ['OTHER', true],
  ])('asks whether income varies for %s: %s', (incomeType, asked) => {
    const questions = questionsOf(
      { ...EMPTY_PROFILE_ANSWERS, incomeType },
      'INCOME',
    )
    expect(questions?.includes('incomeVaries')).toBe(asked)
  })

  it('asks how bills are split only for partnered people', () => {
    expect(
      questionsOf(
        { ...EMPTY_PROFILE_ANSWERS, maritalStatus: 'PARTNERED' },
        'FAMILY',
      ),
    ).toEqual(['maritalStatus', 'billSplit', 'dependents'])
    expect(
      questionsOf(
        { ...EMPTY_PROFILE_ANSWERS, maritalStatus: 'DATING' },
        'FAMILY',
      ),
    ).toEqual(['maritalStatus', 'dependents'])
  })

  it('asks the support details only when the person helps someone', () => {
    expect(
      questionsOf(
        { ...EMPTY_PROFILE_ANSWERS, supportsSomeone: true },
        'SUPPORT',
      ),
    ).toEqual([
      'supportsSomeone',
      'supportWho',
      'supportMonthlyCents',
      'supportPayment',
    ])
    expect(
      questionsOf(
        { ...EMPTY_PROFILE_ANSWERS, supportsSomeone: false },
        'SUPPORT',
      ),
    ).toEqual(['supportsSomeone'])
  })
})

describe('clearHiddenAnswers', () => {
  it('drops the bill split when the person is no longer partnered', () => {
    const answers = clearHiddenAnswers({
      ...EMPTY_PROFILE_ANSWERS,
      maritalStatus: 'SINGLE',
      billSplit: 'EQUAL',
    })
    expect(answers.billSplit).toBeNull()
    expect(answers.maritalStatus).toBe('SINGLE')
  })

  it('drops income variation for salaried people', () => {
    expect(
      clearHiddenAnswers({
        ...EMPTY_PROFILE_ANSWERS,
        incomeType: 'CLT',
        incomeVaries: true,
      }).incomeVaries,
    ).toBeNull()
  })

  it('drops the support details when the person helps nobody', () => {
    const answers = clearHiddenAnswers({
      ...EMPTY_PROFILE_ANSWERS,
      supportsSomeone: false,
      supportWho: 'mãe',
      supportMonthlyCents: 60_000,
      supportPayment: 'CASH',
    })
    expect(answers).toMatchObject({
      supportsSomeone: false,
      supportWho: null,
      supportMonthlyCents: null,
      supportPayment: null,
    })
  })

  it('keeps visible answers and the dependents untouched', () => {
    const answers: ProfileAnswers = {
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
      mainGoal: 'Quitar o carro',
      adviceStyle: 'DIRECT',
    }
    expect(clearHiddenAnswers(answers)).toEqual(answers)
  })
})

describe('ageFrom', () => {
  it('counts the years since the birth year', () => {
    expect(ageFrom(2022, '2026-12-17')).toBe(4)
  })
})
