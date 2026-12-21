import { formatDate } from './format'
import type {
  MonthStatus,
  Recurrence,
  RecurrenceDirection,
} from './http/recurrences'

const MONTH_NAMES = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]

/** 'YYYY-MM' as 'jun/27'. */
export function shortMonth(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]}/${month.slice(2, 4)}`
}

/** Where it leaves from: the account, any account, or the salary (payroll deduction). */
export function recurrenceSourceText(
  r: Pick<Recurrence, 'payrollDeduction' | 'payrollSource' | 'account'>,
): string {
  if (r.payrollDeduction) {
    return r.payrollSource
      ? `Descontado em folha (${r.payrollSource.description})`
      : 'Descontado em folha'
  }
  return r.account?.name ?? 'Qualquer conta'
}

export function recurrenceRuleText(
  r: Pick<Recurrence, 'dayRule' | 'dayValue'>,
): string {
  return r.dayRule === 'DAY_OF_MONTH'
    ? `Todo dia ${r.dayValue}`
    : `${r.dayValue}º dia útil`
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

export function recurrenceStatusText(
  status: MonthStatus,
  direction: RecurrenceDirection,
): string {
  if (status.state === 'PAID') {
    return `${direction === 'IN' ? 'recebido' : 'pago'} ${formatDate(status.date).slice(0, 5)}`
  }
  if (status.state === 'LATE') {
    // "Atrasado" is for bills; income that did not arrive is a notice, not a debt.
    return direction === 'IN'
      ? `não recebido há ${plural(status.days, 'dia', 'dias')}`
      : `atrasado ${plural(status.days, 'dia', 'dias')}`
  }
  const verb = direction === 'IN' ? 'previsto' : 'vence'
  if (status.days === 0) return `${verb} hoje`
  if (status.days === 1) return `${verb} amanhã`
  return `${verb} em ${status.days} dias`
}
