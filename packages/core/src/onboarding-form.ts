import { z } from 'zod'

import type { ProfileAnswersUpdate } from './http/profile'
import { parseReaisToCents } from './money'
import {
  ADVICE_STYLES,
  BILL_SPLITS,
  DEPENDENT_KINDS,
  INCOME_TYPES,
  MARITAL_STATUSES,
  onboardingSteps,
  type ProfileAnswers,
  type StepKey,
  SUPPORT_PAYMENTS,
} from './onboarding'

/** Same limits as the API (`profile-schema.ts`). */
const MAX_DEPENDENTS = 20
const MAX_CENTS = 100_000_000
const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

const choice = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.enum(values), z.literal('')])
const yesNo = z.enum(['yes', 'no', ''])
const text = (max: number) =>
  z.string().refine((v) => v.trim().length <= max, `Use até ${max} caracteres.`)

/** Empty is "not answered"; otherwise reais between R$ 0,01 and R$ 1.000.000,00. */
function optionalMoney(value: string): number | null {
  return value.trim() === '' ? null : parseReaisToCents(value)
}
const money = z.string().refine((v) => {
  if (v.trim() === '') return true
  const cents = optionalMoney(v)
  return cents !== null && cents <= MAX_CENTS
}, 'Valor inválido.')

const dependentFormSchema = z.object({
  name: text(60),
  kind: z.enum(DEPENDENT_KINDS),
  birthYear: z.string().refine((v) => {
    if (v.trim() === '') return true
    const year = Number(v)
    return (
      Number.isInteger(year) && year >= 1900 && year <= new Date().getFullYear()
    )
  }, 'Ano de nascimento inválido.'),
  monthlyCost: money,
})

/** Onboarding form, shared by the web page and the app screen. */
export const profileFormSchema = z.object({
  incomeType: choice(INCOME_TYPES),
  incomeVaries: yesNo,
  maritalStatus: choice(MARITAL_STATUSES),
  billSplit: choice(BILL_SPLITS),
  dependents: z
    .array(dependentFormSchema)
    .max(MAX_DEPENDENTS, `Informe de 0 a ${MAX_DEPENDENTS} dependentes.`),
  supportsSomeone: yesNo,
  supportWho: text(80),
  supportMonthly: money,
  supportPayment: choice(SUPPORT_PAYMENTS),
  mainGoal: text(280),
  mainGoalDeadline: z
    .string()
    .refine((v) => v === '' || YEAR_MONTH.test(v), 'Mês inválido.'),
  adviceStyle: choice(ADVICE_STYLES),
  worry: text(500),
})

export type ProfileForm = z.infer<typeof profileFormSchema>
export type DependentForm = ProfileForm['dependents'][number]

export const EMPTY_DEPENDENT_FORM: DependentForm = {
  name: '',
  kind: 'CHILD',
  birthYear: '',
  monthlyCost: '',
}

const centsToInput = (cents: number | null) =>
  cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',')
const fromBool = (value: boolean | null) =>
  value === null ? '' : value ? 'yes' : 'no'
const toBool = (value: 'yes' | 'no' | '') =>
  value === '' ? null : value === 'yes'
const orNull = <T extends string>(value: T | '') =>
  value === '' ? null : value
const textOrNull = (value: string) => value.trim() || null

export function toProfileForm(answers: ProfileAnswers): ProfileForm {
  return {
    incomeType: answers.incomeType ?? '',
    incomeVaries: fromBool(answers.incomeVaries),
    maritalStatus: answers.maritalStatus ?? '',
    billSplit: answers.billSplit ?? '',
    dependents: answers.dependents.map((d) => ({
      name: d.name ?? '',
      kind: d.kind,
      birthYear: d.birthYear === null ? '' : String(d.birthYear),
      monthlyCost: centsToInput(d.monthlyCostCents),
    })),
    supportsSomeone: fromBool(answers.supportsSomeone),
    supportWho: answers.supportWho ?? '',
    supportMonthly: centsToInput(answers.supportMonthlyCents),
    supportPayment: answers.supportPayment ?? '',
    mainGoal: answers.mainGoal ?? '',
    mainGoalDeadline: answers.mainGoalDeadline ?? '',
    adviceStyle: answers.adviceStyle ?? '',
    worry: answers.worry ?? '',
  }
}

/** The form read as answers; call after the schema accepted it. */
export function toProfileAnswers(form: ProfileForm): ProfileAnswers {
  return {
    incomeType: orNull(form.incomeType),
    incomeVaries: toBool(form.incomeVaries),
    maritalStatus: orNull(form.maritalStatus),
    billSplit: orNull(form.billSplit),
    dependents: form.dependents.map((d) => ({
      name: textOrNull(d.name),
      kind: d.kind,
      birthYear: d.birthYear.trim() === '' ? null : Number(d.birthYear),
      monthlyCostCents: optionalMoney(d.monthlyCost),
    })),
    supportsSomeone: toBool(form.supportsSomeone),
    supportWho: textOrNull(form.supportWho),
    supportMonthlyCents: optionalMoney(form.supportMonthly),
    supportPayment: orNull(form.supportPayment),
    mainGoal: textOrNull(form.mainGoal),
    mainGoalDeadline: orNull(form.mainGoalDeadline),
    adviceStyle: orNull(form.adviceStyle),
    worry: textOrNull(form.worry),
  }
}

/** What "Continuar" saves: only the questions the step shows right now. */
export function toStepUpdate(
  form: ProfileForm,
  step: StepKey,
): ProfileAnswersUpdate {
  const answers = toProfileAnswers(form)
  const questions =
    onboardingSteps(answers).find((s) => s.key === step)?.questions ?? []
  return Object.fromEntries(questions.map((q) => [q, answers[q]]))
}

/** Form fields the step validates before saving. */
export function stepFormFields(
  form: ProfileForm,
  step: StepKey,
): (keyof ProfileForm)[] {
  const questions =
    onboardingSteps(toProfileAnswers(form)).find((s) => s.key === step)
      ?.questions ?? []
  return questions.map((q) =>
    q === 'supportMonthlyCents' ? 'supportMonthly' : (q as keyof ProfileForm),
  )
}
