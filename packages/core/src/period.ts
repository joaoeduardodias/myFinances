import type { IsoDate } from './types'

const saoPauloDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Hoje em America/Sao_Paulo como 'YYYY-MM-DD'. */
export function todayInSaoPaulo(now = new Date()): IsoDate {
  return saoPauloDate.format(now)
}

/** Dias do mês (month de 1 a 12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Primeiro e último dia do mês (month de 1 a 12). */
export function monthRange(
  year: number,
  month: number,
): { from: IsoDate; to: IsoDate } {
  const mm = String(month).padStart(2, '0')
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${String(daysInMonth(year, month)).padStart(2, '0')}`,
  }
}

/** Primeiro e último dia do mês corrente em America/Sao_Paulo. */
export function currentMonthRange(now = new Date()): {
  from: IsoDate
  to: IsoDate
} {
  const today = todayInSaoPaulo(now)
  const [year, month] = today.split('-').map(Number)
  return monthRange(year, month)
}

/** Dia do mês e total de dias do mês de uma data. */
export function monthProgress(today: IsoDate): {
  day: number
  daysInMonth: number
} {
  const [year, month, day] = today.split('-').map(Number)
  return { day, daysInMonth: daysInMonth(year, month) }
}

/** Dias de calendário de `from` até `to` (negativo se `to` for anterior). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  const toUtc = (date: IsoDate) => {
    const [year, month, day] = date.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000)
}

/** Vencimento em palavras: 'hoje', 'amanhã', 'em N dias', 'vencida ontem', 'vencida há N dias'. */
export function dueLabel(dueDate: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, dueDate)
  if (days === 0) return 'hoje'
  if (days === 1) return 'amanhã'
  if (days > 1) return `em ${days} dias`
  if (days === -1) return 'vencida ontem'
  return `vencida há ${-days} dias`
}
