import { annualAnalysis } from '@/lib/finance/annual-analysis'
import { closedMonths, monthlyCategorySpend } from '@/lib/finance/category-limits'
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

const RESERVE_MONTHS = 6

export type MonthReport = {
  month: string
  previousMonth: string | null
  partial: boolean
  score: HealthScore
  split: BudgetSplit
  categories: ComparedCategory[]
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

/** Contas e Carteira (sem cartões) mais os investimentos: o que dá para usar numa emergência hoje. */
async function loadReserveCents(userId: string): Promise<number> {
  const [accounts, investments] = await Promise.all([
    prisma.account.findMany({ where: { userId, type: { in: ['BANK', 'WALLET'] } }, select: { balanceCents: true } }),
    prisma.investment.findMany({ where: { userId }, select: { balanceCents: true } }),
  ])
  return [...accounts, ...investments].reduce((sum, row) => sum + row.balanceCents, 0)
}

/**
 * Relatório de um mês da janela de 12: a nota de saúde, o 50/30/20 e as
 * maiores categorias contra o mês anterior. Dívidas, tetos e reserva usam
 * os números de hoje (não há histórico deles).
 */
export async function buildMonthReport(userId: string, today: IsoDate, month: string): Promise<MonthReport> {
  const [input, limitRows, debts, reserveCents] = await Promise.all([
    loadAnalysisInput(userId, today),
    prisma.categoryLimit.findMany({ where: { userId, status: 'ACTIVE' } }),
    listDebts(userId, today),
    loadReserveCents(userId),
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

  const closed = new Set(closedMonths(today, RESERVE_MONTHS, input.firstDate))
  const essentialMedianCents = median(current.months.filter((m) => closed.has(m.month)).map((m) => m.essentialCents))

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
    }),
    split: budgetSplit(current.totals),
    categories: compareCategories(current.categories, previous?.categories ?? null),
  }
}
