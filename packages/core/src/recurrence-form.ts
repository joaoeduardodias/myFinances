import { z } from 'zod'

import type {
  CreateRecurrenceInput,
  DayRule,
  Recurrence,
  RecurrenceDirection,
  RecurrenceInput,
  RecurrenceKind,
  UpdateRecurrenceInput,
} from './http/recurrences'
import { centsToInput, parseReaisToCents } from './money'

const MAX_DAY: Record<DayRule, number> = {
  DAY_OF_MONTH: 31,
  NTH_BUSINESS_DAY: 23,
}

export const MAX_INSTALLMENTS = 600

export const RECURRENCE_KIND_LABELS: Record<RecurrenceKind, string> = {
  MONTHLY: 'Mensal',
  LOAN: 'Empréstimo',
  EXTERNAL: 'Fora da Pluggy',
}

/** Saída que pode vir abatida do salário: empréstimo ou mensal (plano de saúde, sindicato). */
export function canBePayroll(data: {
  kind: RecurrenceKind
  direction: RecurrenceDirection
}) {
  return data.kind !== 'EXTERNAL' && data.direction === 'OUT'
}

/** Descontado em folha: sai do salário, sem conta e sempre como saída. */
export function isPayroll(data: {
  kind: RecurrenceKind
  direction: RecurrenceDirection
  payroll: boolean
}) {
  return canBePayroll(data) && data.payroll
}

/** Recurrence create/edit form, shared by the web dialog and the app screen. */
export const recurrenceFormSchema = z
  .object({
    kind: z.enum(['MONTHLY', 'LOAN', 'EXTERNAL']),
    description: z.string().trim().min(1, { message: 'Descrição obrigatória' }),
    // Vazio = qualquer conta.
    accountId: z.string(),
    direction: z.enum(['IN', 'OUT']),
    amount: z.string().refine((v) => parseReaisToCents(v) !== null, {
      message: 'Informe um valor válido',
    }),
    dayRule: z.enum(['DAY_OF_MONTH', 'NTH_BUSINESS_DAY']),
    dayValue: z.string().trim(),
    policy: z.enum(['ANTICIPATE', 'POSTPONE', 'KEEP']),
    remaining: z.string().trim(),
    payroll: z.boolean(),
    // Vazio = sem recebimento para escolher (o dia é informado à mão).
    payrollSourceId: z.string(),
  })
  .superRefine((data, ctx) => {
    const max = MAX_DAY[data.dayRule]
    const n = Number(data.dayValue)
    const followsSalary = isPayroll(data) && data.payrollSourceId !== ''
    if (!followsSalary && (!/^\d+$/.test(data.dayValue) || n < 1 || n > max)) {
      ctx.addIssue({
        code: 'custom',
        path: ['dayValue'],
        message: `Informe um dia de 1 a ${max}`,
      })
    }
    const remaining = Number(data.remaining)
    if (
      data.kind === 'LOAN' &&
      data.remaining !== '' &&
      (!/^\d+$/.test(data.remaining) ||
        remaining < 1 ||
        remaining > MAX_INSTALLMENTS)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['remaining'],
        message: `Informe de 1 a ${MAX_INSTALLMENTS} parcelas`,
      })
    }
  })

export type RecurrenceFormValues = z.infer<typeof recurrenceFormSchema>

/** O salário principal: o de maior valor com "salario" no texto, ou o maior recebimento. */
export function defaultPayrollSource(
  incomes: Recurrence[],
): Recurrence | undefined {
  const salaries = incomes.filter((i) => /salario|salário/i.test(i.description))
  const pool = salaries.length > 0 ? salaries : incomes
  return [...pool].sort(
    (a, b) => b.expectedAmountCents - a.expectedAmountCents,
  )[0]
}

export function recurrenceToFormValues(
  recurrence?: Recurrence,
): RecurrenceFormValues {
  return {
    kind: recurrence?.kind ?? 'MONTHLY',
    description: recurrence?.description ?? '',
    accountId: recurrence?.accountId ?? '',
    direction: recurrence?.direction ?? 'OUT',
    amount: recurrence ? centsToInput(recurrence.expectedAmountCents) : '',
    dayRule: recurrence?.dayRule ?? 'DAY_OF_MONTH',
    dayValue: recurrence?.dayValue.toString() ?? '',
    policy: recurrence?.nonBusinessDayPolicy ?? 'ANTICIPATE',
    remaining: recurrence?.remainingInstallments?.toString() ?? '',
    payroll: recurrence?.payrollDeduction ?? false,
    payrollSourceId: recurrence?.payrollSourceId ?? '',
  }
}

/**
 * Description, amount and schedule (create and edit). In payroll the due date
 * is the one of the salary the installment is taken from.
 */
export function recurrenceRuleInput(
  values: RecurrenceFormValues,
  payrollSource?: Recurrence,
): RecurrenceInput {
  const salary = isPayroll(values) ? payrollSource : undefined
  return {
    description: values.description.trim(),
    expectedAmountCents: parseReaisToCents(values.amount) ?? 0,
    dayRule: salary?.dayRule ?? values.dayRule,
    dayValue: salary?.dayValue ?? Number(values.dayValue),
    nonBusinessDayPolicy: salary?.nonBusinessDayPolicy ?? values.policy,
  }
}

export function recurrenceCreateInput(
  values: RecurrenceFormValues,
  payrollSource?: Recurrence,
): CreateRecurrenceInput {
  const payrollLoan = isPayroll(values)
  const salary = payrollLoan ? payrollSource : undefined
  return {
    kind: values.kind,
    ...(values.kind !== 'EXTERNAL' &&
      !payrollLoan &&
      values.accountId && { accountId: values.accountId }),
    ...recurrenceRuleInput(values, salary),
    direction: payrollLoan ? 'OUT' : values.direction,
    ...(values.kind === 'LOAN' &&
      values.remaining !== '' && {
        remainingInstallments: Number(values.remaining),
      }),
    ...(payrollLoan && { payrollDeduction: true }),
    ...(salary && { payrollSourceId: salary.id }),
  }
}

/**
 * Na edição vão só tipo, conta e parcelas que mudaram: reenviar as parcelas
 * regravaria o dia em que foram informadas e desfaria o desconto dos vínculos.
 */
export function changedRecurrenceFields(
  recurrence: Recurrence,
  values: RecurrenceFormValues,
): UpdateRecurrenceInput {
  const payroll = isPayroll(values)
  const accountId =
    values.kind === 'EXTERNAL' || payroll ? null : values.accountId || null
  const remaining =
    values.kind === 'LOAN' && values.remaining !== ''
      ? Number(values.remaining)
      : null
  return {
    ...(values.kind !== recurrence.kind && { kind: values.kind }),
    ...(accountId !== recurrence.accountId && { accountId }),
    ...(payroll !== recurrence.payrollDeduction && {
      payrollDeduction: payroll,
    }),
    ...(payroll &&
      values.payrollSourceId !== '' &&
      values.payrollSourceId !== recurrence.payrollSourceId && {
        payrollSourceId: values.payrollSourceId,
      }),
    ...(values.kind === 'LOAN' &&
      remaining !== recurrence.remainingInstallments && {
        remainingInstallments: remaining,
      }),
  }
}
