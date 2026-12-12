import { z } from 'zod'

import { isoDate } from '../transactions/transaction-schema'

const MAX_CENTS = 1_000_000_000

const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido (use AAAA-MM).')
const cents = (message: string) => z.number().int().min(1, message).max(MAX_CENTS)

export const goalCategorySchema = z.enum(['TRAVEL', 'RESERVE', 'ASSETS', 'INVESTMENTS', 'OTHER'])
export const goalModeSchema = z.enum(['MANUAL', 'LINKED'])
export const goalStatusSchema = z.enum(['ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'])

export const goalSourceInput = z
  .object({ investmentId: z.string().uuid().optional(), accountId: z.string().uuid().optional() })
  .refine((s) => (s.investmentId === undefined) !== (s.accountId === undefined), 'Escolha um investimento ou uma conta.')

const goalFields = {
  name: z.string().trim().min(1, 'Informe o nome da meta.').max(60, 'Use até 60 caracteres.'),
  category: goalCategorySchema,
  targetCents: cents('Informe um valor maior que zero.'),
  deadlineMonth: yearMonth.nullable().optional(),
  monthlyCents: z.number().int().min(0, 'O aporte não pode ser negativo.').max(MAX_CENTS),
  annualRate: z.number().min(0).max(1, 'Informe a taxa ao ano até 100%.').nullable().optional(),
  mode: goalModeSchema,
  sources: z.array(goalSourceInput).max(20).optional(),
}

export const createGoalInput = z
  .object({ ...goalFields, initialCents: cents('Informe um valor maior que zero.').optional() })
  .superRefine((input, ctx) => {
    if (input.mode === 'LINKED' && !input.sources?.length) {
      ctx.addIssue({ code: 'custom', path: ['sources'], message: 'Escolha ao menos uma fonte.' })
    }
    if (input.mode === 'MANUAL' && input.sources?.length) {
      ctx.addIssue({ code: 'custom', path: ['sources'], message: 'Meta à mão não tem fontes.' })
    }
    if (input.mode === 'LINKED' && input.initialCents !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['initialCents'],
        message: 'Na meta ligada o valor guardado vem das fontes.',
      })
    }
  })

export const updateGoalInput = z
  .object({
    ...goalFields,
    status: z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED'], { message: 'Situação inválida.' }),
  })
  .partial()

export const contributionInput = z.object({
  kind: z.enum(['DEPOSIT', 'WITHDRAWAL']),
  amountCents: cents('Informe um valor maior que zero.'),
  date: isoDate,
  note: z.string().trim().max(120).nullable().optional(),
})

export const goalView = z.object({
  id: z.string(),
  name: z.string(),
  category: goalCategorySchema,
  targetCents: z.number().int(),
  deadlineMonth: z.string().nullable(),
  monthlyCents: z.number().int(),
  annualRate: z.number().nullable(),
  mode: goalModeSchema,
  status: goalStatusSchema,
  completedAt: z.date().nullable(),
  savedCents: z.number().int(),
  investedCents: z.number().int().nullable(),
  sourcesMissing: z.boolean(),
  sources: z.array(
    z.object({ kind: z.enum(['INVESTMENT', 'ACCOUNT']), id: z.string(), name: z.string(), balanceCents: z.number() }),
  ),
})

export type CreateGoalInput = z.infer<typeof createGoalInput>
export type UpdateGoalInput = z.infer<typeof updateGoalInput>
export type ContributionInput = z.infer<typeof contributionInput>
export type GoalSourceInput = z.infer<typeof goalSourceInput>
