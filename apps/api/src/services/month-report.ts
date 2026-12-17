import { annualAnalysis } from '@/lib/finance/annual-analysis'
import { monthlyCategorySpend } from '@/lib/finance/category-limits'
import {
  type BudgetSplit,
  budgetSplit,
  type ComparedCategory,
  compareCategories,
  type HealthScore,
  healthScore,
  spentOf,
} from '@/lib/finance/health-report'
import { prisma } from '@/lib/prisma'
import type { IsoDate } from '@/lib/today'

import { debtInstallmentsCents, listDebts } from './debts'
import { analysisMonths, loadAnalysisInput } from './load-analysis'
import { essentialMedian, loadReserveTarget, loadSavedCents } from './reserve'

export type MonthReport = {
  month: string
  previousMonth: string | null
  partial: boolean
  score: HealthScore
  split: BudgetSplit
  categories: ComparedCategory[]
  reserveTargetMonths: number
}

/**
 * Relatório de um mês da janela de 12: a nota de saúde, o 50/30/20 e as
 * maiores categorias contra o mês anterior. Dívidas, tetos e reserva usam
 * os números de hoje (não há histórico deles).
 */
export async function buildMonthReport(userId: string, today: IsoDate, month: string): Promise<MonthReport> {
  const [input, limitRows, debts, reserveCents, reserveTarget] = await Promise.all([
    loadAnalysisInput(userId, today),
    prisma.categoryLimit.findMany({ where: { userId, status: 'ACTIVE' } }),
    listDebts(userId, today),
    loadSavedCents(userId),
    loadReserveTarget(userId),
  ])
  const window = analysisMonths(today)
  const index = window.indexOf(month)
  const previousMonth = index > 0 ? window[index - 1] : null

  const analysis = (m: string) => annualAnalysis({ ...input, today, month: m })
  const current = analysis(month)
  const previous = previousMonth ? analysis(previousMonth) : null

  const spend = monthlyCategorySpend(input.transactions, input.overrides).get(month)
  const limits = limitRows.flatMap((row) =>
    row.limitCents === null
      ? []
      : [{ limitCents: row.limitCents, spentCents: Math.max(0, spend?.get(row.category) ?? 0) }],
  )

  const essentialMedianCents = essentialMedian(input, today)

  return {
    month,
    previousMonth,
    partial: month === today.slice(0, 7),
    score: healthScore({
      incomeCents: current.totals.incomeCents,
      spentCents: spentOf(current.totals),
      debtInstallmentsCents: debtInstallmentsCents(debts),
      limits,
      reserveCents,
      essentialMedianCents,
      reserveTargetMonths: reserveTarget.months,
    }),
    split: budgetSplit(current.totals),
    categories: compareCategories(current.categories, previous?.categories ?? null),
    reserveTargetMonths: reserveTarget.months,
  }
}
