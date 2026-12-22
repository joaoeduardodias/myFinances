import { estimatedIncomeCents } from '@myfinances/core/onboarding'
import { annualAnalysis } from '@/lib/finance/annual-analysis'
import { closedMonths } from '@/lib/finance/category-limits'

import { type ReserveReason, reserveAmount, reserveTargetMonths } from '@/lib/finance/reserve-target'
import { prisma } from '@/lib/prisma'
import type { IsoDate } from '@/lib/today'

import { loadAnalysisInput } from './load-analysis'
import { answersOf } from './user-profile'

/** Meses fechados usados na mediana do gasto essencial. */
const ESSENTIAL_MONTHS = 6

export type Reserve = {
  /** Contas e Carteira (sem cartões) mais investimentos. */
  savedCents: number
  essentialMedianCents: number
  targetMonths: number
  reasons: ReserveReason[]
  /** Meses × gasto essencial, ou × renda informada quando não há gasto (`estimated`). */
  targetCents: number | null
  estimated: boolean
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

/** Soma dos investimentos do usuário. */
export async function loadInvestmentsCents(userId: string): Promise<number> {
  const investments = await prisma.investment.findMany({ where: { userId }, select: { balanceCents: true } })
  return investments.reduce((sum, row) => sum + row.balanceCents, 0)
}

/** O que dá para usar numa emergência hoje. */
export async function loadSavedCents(userId: string): Promise<number> {
  const [accounts, investmentsCents] = await Promise.all([
    prisma.account.findMany({ where: { userId, type: { in: ['BANK', 'WALLET'] } }, select: { balanceCents: true } }),
    loadInvestmentsCents(userId),
  ])
  return accounts.reduce((sum, row) => sum + row.balanceCents, 0) + investmentsCents
}

export async function loadReserveTarget(userId: string): Promise<{ months: number; reasons: ReserveReason[] }> {
  return reserveTargetMonths(answersOf(await prisma.userProfile.findUnique({ where: { userId } })))
}

/** Mediana do essencial dos últimos 6 meses fechados. */
export function essentialMedian(
  input: Awaited<ReturnType<typeof loadAnalysisInput>>,
  today: IsoDate,
): number {
  const closed = new Set(closedMonths(today, ESSENTIAL_MONTHS, input.firstDate))
  const { months } = annualAnalysis({ ...input, today })
  return median(months.filter((m) => closed.has(m.month)).map((m) => m.essentialCents))
}

export async function loadReserve(userId: string, today: IsoDate): Promise<Reserve> {
  const [input, savedCents, row] = await Promise.all([
    loadAnalysisInput(userId, today),
    loadSavedCents(userId),
    prisma.userProfile.findUnique({ where: { userId } }),
  ])
  const answers = answersOf(row)
  const target = reserveTargetMonths(answers)
  const essentialMedianCents = essentialMedian(input, today)
  return {
    savedCents,
    essentialMedianCents,
    targetMonths: target.months,
    reasons: target.reasons,
    ...reserveAmount({ months: target.months, essentialMedianCents, estimatedIncomeCents: estimatedIncomeCents(answers) }),
  }
}
