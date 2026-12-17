import { z } from 'zod'

import { parsePercent } from './holdings'
import type { GoalInput } from './http/goals'
import { parseReaisToCents } from './money'

const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const ZERO = /^0+(,0{1,2})?$/

/** Optional amount: empty or zero is 0, otherwise a valid value in reais. */
function optionalCents(text: string): number | null {
  const trimmed = text.replace(/^R\$/, '').trim()
  if (trimmed === '' || ZERO.test(trimmed)) return 0
  return parseReaisToCents(trimmed)
}

/** Percent typed with comma, as a fraction; empty is no rate. */
function optionalRate(text: string): number | null | undefined {
  if (text.trim() === '') return null
  const rate = parsePercent(text)
  // Rounded so "10,65" is 0.1065 and not a float neighbor of it.
  return rate === null ? undefined : Math.round(rate * 1e6) / 1e6
}

/** Goal create/edit form, shared by the web page and the app screen. */
export const goalFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Informe o nome da meta.')
      .max(60, 'Use até 60 caracteres.'),
    category: z.enum(['TRAVEL', 'RESERVE', 'ASSETS', 'INVESTMENTS', 'OTHER']),
    target: z
      .string()
      .refine(
        (v) => parseReaisToCents(v) !== null,
        'Informe um valor maior que zero.',
      ),
    /** `YYYY-MM` or empty. */
    deadline: z
      .string()
      .refine((v) => v === '' || YEAR_MONTH.test(v), 'Mês inválido.'),
    monthly: z
      .string()
      .refine((v) => optionalCents(v) !== null, 'Valor inválido.'),
    rate: z
      .string()
      .refine(
        (v) => optionalRate(v) !== undefined,
        'Informe a taxa ao ano, de 0 a 99,99%.',
      ),
    mode: z.enum(['MANUAL', 'LINKED']),
    initial: z
      .string()
      .refine((v) => optionalCents(v) !== null, 'Valor inválido.'),
    sources: z.array(
      z.union([
        z.object({ investmentId: z.string() }),
        z.object({ accountId: z.string() }),
      ]),
    ),
  })
  .superRefine((form, ctx) => {
    if (form.mode === 'LINKED' && form.sources.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['sources'],
        message: 'Escolha ao menos uma fonte.',
      })
    }
  })

export type GoalForm = z.infer<typeof goalFormSchema>

export function toGoalInput(form: GoalForm): GoalInput {
  const input: GoalInput = {
    name: form.name.trim(),
    category: form.category,
    targetCents: parseReaisToCents(form.target) ?? 0,
    deadlineMonth: form.deadline || null,
    monthlyCents: optionalCents(form.monthly) ?? 0,
    annualRate: optionalRate(form.rate) ?? null,
    mode: form.mode,
  }
  if (form.mode === 'LINKED') return { ...input, sources: form.sources }
  const initialCents = optionalCents(form.initial) ?? 0
  return initialCents > 0 ? { ...input, initialCents } : input
}

const MAX_GOAL_NAME = 60

/** Name and deadline a link may suggest (the onboarding goal); invalid parts are dropped. */
export function goalPrefill(
  name: string | null | undefined,
  deadline: string | null | undefined,
): { name: string; deadline: string } {
  return {
    name: (name ?? '').trim().slice(0, MAX_GOAL_NAME),
    deadline: deadline && YEAR_MONTH.test(deadline) ? deadline : '',
  }
}
