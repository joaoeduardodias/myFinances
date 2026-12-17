import type { SpendGroup } from './analysis'
import { getApi } from './client'

export type ScorePartKey = 'SURPLUS' | 'DEBTS' | 'LIMITS' | 'RESERVE'
export type ScoreMissing = 'NO_INCOME' | 'NO_LIMITS' | 'NO_ESSENTIAL'

export interface ScorePart {
  key: ScorePartKey
  /** De 0 a 25, uma casa decimal; `null` quando falta o dado. */
  points: number | null
  ratio: number | null
  missing: ScoreMissing | null
  /** Calculada com os números de hoje. */
  asOfToday: boolean
}

export interface BudgetSplit {
  incomeCents: number
  needsCents: number
  wantsCents: number
  futureCents: number
  unclassifiedCents: number
}

export interface ComparedCategory {
  category: string | null
  group: SpendGroup
  totalCents: number
  /** `null` quando o mês anterior está fora da janela. */
  previousCents: number | null
}

export interface MonthReport {
  month: string
  previousMonth: string | null
  /** Mês corrente, ainda não fechado. */
  partial: boolean
  score: { total: number | null; parts: ScorePart[] }
  split: BudgetSplit
  categories: ComparedCategory[]
  /** Alvo da parte Reserva, em meses de essencial. */
  reserveTargetMonths: number
}

export function getMonthReport(month?: string) {
  return getApi()
    .get('reports/month', { searchParams: month ? { month } : {} })
    .json<MonthReport>()
}

export function monthReportQueryKey(month: string | undefined) {
  return ['reports', 'month', month ?? 'current'] as const
}
