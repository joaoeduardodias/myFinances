import {
  ADVICE_STYLES,
  BILL_SPLITS,
  DEPENDENT_KINDS,
  INCOME_TYPES,
  MARITAL_STATUSES,
  SUPPORT_PAYMENTS,
} from '@myfinances/core/onboarding'
import { z } from 'zod'

const MAX_DEPENDENTS = 20
const MAX_CENTS = 100_000_000
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/** Texto livre: espaços nas pontas saem e vazio vira `null`. */
const freeText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use até ${max} caracteres.`)
    .transform((v) => (v === '' ? null : v))
    .nullable()

const cents = z
  .number()
  .int()
  .min(1, 'Informe um valor entre R$ 0,01 e R$ 1.000.000,00.')
  .max(MAX_CENTS, 'Informe um valor entre R$ 0,01 e R$ 1.000.000,00.')

export const dependentSchema = z.object({
  name: freeText(60),
  kind: z.enum(DEPENDENT_KINDS),
  birthYear: z
    .number()
    .int()
    .min(1900, 'Ano de nascimento inválido.')
    .refine((year) => year <= new Date().getUTCFullYear(), 'Ano de nascimento inválido.')
    .nullable(),
  monthlyCostCents: cents.nullable(),
})

export const answersSchema = z.object({
  incomeType: z.enum(INCOME_TYPES).nullable(),
  incomeVaries: z.boolean().nullable(),
  maritalStatus: z.enum(MARITAL_STATUSES).nullable(),
  billSplit: z.enum(BILL_SPLITS).nullable(),
  dependents: z.array(dependentSchema).max(MAX_DEPENDENTS, `Informe de 0 a ${MAX_DEPENDENTS} dependentes.`),
  supportsSomeone: z.boolean().nullable(),
  supportWho: freeText(80),
  supportMonthlyCents: cents.nullable(),
  supportPayment: z.enum(SUPPORT_PAYMENTS).nullable(),
  mainGoal: freeText(280),
  mainGoalDeadline: z.string().regex(MONTH, 'Mês inválido.').nullable(),
  adviceStyle: z.enum(ADVICE_STYLES).nullable(),
  worry: freeText(500),
})

/** Uma etapa por vez: só os campos que vieram mudam. */
export const profileUpdateSchema = answersSchema.partial().extend({
  complete: z.literal(true).optional(),
  dismiss: z.literal(true).optional(),
})

export const profileResponseSchema = z.object({
  answers: answersSchema,
  completedAt: z.string().nullable(),
  dismissedAt: z.string().nullable(),
  reserve: z.object({
    targetMonths: z.number().int(),
    reasons: z.array(z.enum(['STABLE_INCOME', 'SALARIED', 'VARIABLE_INCOME', 'DEFAULT', 'DEPENDENTS'])),
    savedCents: z.number().int(),
    essentialMedianCents: z.number().int(),
  }),
})

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>
