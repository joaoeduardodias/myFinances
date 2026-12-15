import { fromDbDate } from '@/lib/db-date'
import { installmentProgress, monthlyPaymentCents } from '@/lib/finance/loan-terms'
import { INSTITUTIONS } from '@/lib/pluggy/institutions'
import { prisma } from '@/lib/prisma'
import type { IsoDate } from '@/lib/today'

import {
  loadMonthTxs,
  payrollIncomeWhere,
  recurrenceRuleSelect,
  recurrenceViewSelect,
  toRecurrenceView,
} from './recurrence-view'

export type Debt = {
  id: string
  source: 'PLUGGY' | 'MANUAL'
  name: string
  institution: string | null
  balanceCents: number | null
  /** Lançado à mão: parcela × parcelas que faltam, sem juros. */
  balanceEstimated: boolean
  annualRate: number | null
  monthlyPaymentCents: number | null
  paidInstallments: number | null
  totalInstallments: number | null
  remainingInstallments: number | null
  /** Mês (`YYYY-MM`) da última parcela. */
  endsOn: string | null
  /** Mês (`YYYY-MM`) da contratação: distingue contratos de mesmo nome. */
  contractedOn: string | null
  overdueInstallments: number | null
  /** Descontado em folha: já vem abatido do salário. */
  payrollDeduction: boolean
}

export function institutionName(code: string | null | undefined): string | null {
  return code ? (INSTITUTIONS[code]?.shortName ?? null) : null
}

async function pluggyDebts(userId: string): Promise<Debt[]> {
  const loans = await prisma.loan.findMany({
    where: { userId },
    include: { connection: { select: { institutionCode: true } } },
  })
  return loans.map((loan) => {
    const progress = installmentProgress(loan)
    return {
      id: loan.id,
      source: 'PLUGGY',
      name: loan.productName,
      institution: institutionName(loan.connection.institutionCode),
      balanceCents: loan.outstandingBalanceCents,
      balanceEstimated: false,
      annualRate: loan.annualRate,
      monthlyPaymentCents: monthlyPaymentCents(loan),
      paidInstallments: progress?.paid ?? null,
      totalInstallments: progress?.total ?? null,
      remainingInstallments: progress?.remaining ?? null,
      endsOn: loan.endsOn ? fromDbDate(loan.endsOn).slice(0, 7) : null,
      contractedOn: loan.contractDate ? fromDbDate(loan.contractDate).slice(0, 7) : null,
      overdueInstallments: loan.overdueInstallments,
      payrollDeduction: false,
    }
  })
}

/** Empréstimos confirmados lançados à mão e ainda não quitados. */
async function manualDebts(userId: string, today: IsoDate): Promise<Debt[]> {
  const rows = await prisma.recurrence.findMany({
    where: { userId, kind: 'LOAN', status: 'CONFIRMED' },
    select: recurrenceViewSelect,
  })
  if (rows.length === 0) return []
  const [monthTxs, incomes] = await Promise.all([
    loadMonthTxs(userId, today),
    rows.some((r) => r.payrollDeduction)
      ? prisma.recurrence.findMany({ where: payrollIncomeWhere(userId), select: recurrenceRuleSelect })
      : Promise.resolve([]),
  ])
  return rows
    .map((row) => toRecurrenceView(row, today, monthTxs, incomes))
    .filter((view) => !view.paidOff)
    .map((view) => ({
      id: view.id,
      source: 'MANUAL',
      name: view.description,
      institution: null,
      balanceCents: view.loan?.remainingCents ?? null,
      balanceEstimated: view.loan?.remainingCents != null,
      annualRate: null,
      monthlyPaymentCents: view.expectedAmountCents,
      paidInstallments: null,
      totalInstallments: null,
      remainingInstallments: view.loan?.remaining ?? null,
      endsOn: view.loan?.endMonth ?? null,
      contractedOn: null,
      overdueInstallments: null,
      payrollDeduction: view.payrollDeduction,
    }))
}

/** Contratos da Pluggy e empréstimos lançados à mão, do maior saldo ao menor (sem saldo no fim). */
export async function listDebts(userId: string, today: IsoDate): Promise<Debt[]> {
  const [pluggy, manual] = await Promise.all([pluggyDebts(userId), manualDebts(userId, today)])
  return [...pluggy, ...manual].sort((a, b) => (b.balanceCents ?? -1) - (a.balanceCents ?? -1))
}

/** Parcelas mensais que saem do saldo: as descontadas em folha já vêm abatidas do salário. */
export function debtInstallmentsCents(debts: Debt[]): number {
  return debts.reduce((sum, d) => (d.payrollDeduction ? sum : sum + (d.monthlyPaymentCents ?? 0)), 0)
}
