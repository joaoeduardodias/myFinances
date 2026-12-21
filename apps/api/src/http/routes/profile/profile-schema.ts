import {
  ACTIVITIES,
  ADVICE_STYLES,
  HOUSEHOLDS,
  INCOME_RANGES,
  MAIN_PRIORITIES,
  MAX_DEPENDENTS,
  MAX_INCOME_CENTS,
  incomeRangeFor,
} from '@myfinances/core/onboarding'
import { z } from 'zod'

const MONEY_RANGE = 'Informe um valor entre R$ 0,01 e R$ 1.000.000,00.'
const DEPENDENTS_RANGE = `Informe de 0 a ${MAX_DEPENDENTS} dependentes.`

export const answersSchema = z.object({
  monthlyIncomeCents: z.number().int().min(1, MONEY_RANGE).max(MAX_INCOME_CENTS, MONEY_RANGE).nullable(),
  incomeRange: z.enum(INCOME_RANGES).nullable(),
  activities: z
    .array(z.enum(ACTIVITIES))
    .refine((list) => new Set(list).size === list.length, 'Marque cada atividade uma vez.')
    .nullable(),
  household: z.enum(HOUSEHOLDS).nullable(),
  dependentsCount: z.number().int().min(0, DEPENDENTS_RANGE).max(MAX_DEPENDENTS, DEPENDENTS_RANGE).nullable(),
  mainPriority: z.enum(MAIN_PRIORITIES).nullable(),
  adviceStyle: z.enum(ADVICE_STYLES).nullable(),
})

/** Uma etapa por vez: só os campos que vieram mudam. */
export const profileUpdateSchema = answersSchema
  .partial()
  .extend({
    complete: z.literal(true).optional(),
    dismiss: z.literal(true).optional(),
  })
  .refine(
    ({ monthlyIncomeCents, incomeRange }) =>
      monthlyIncomeCents == null || incomeRange == null || incomeRangeFor(monthlyIncomeCents) === incomeRange,
    { message: 'A renda informada não está na faixa escolhida.', path: ['incomeRange'] },
  )

export const profileResponseSchema = z.object({
  answers: answersSchema,
  completedAt: z.string().nullable(),
  dismissedAt: z.string().nullable(),
  reserve: z.object({
    targetMonths: z.number().int(),
    reasons: z.array(z.enum(['STABLE_INCOME', 'SALARIED', 'VARIABLE_INCOME', 'DEFAULT', 'DEPENDENTS', 'SUPPORTS_FAMILY'])),
    savedCents: z.number().int(),
    essentialMedianCents: z.number().int(),
    targetCents: z.number().int().nullable(),
    estimated: z.boolean(),
  }),
})

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>
