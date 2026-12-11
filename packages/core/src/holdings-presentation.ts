import { formatDate, formatShortMonth } from './format'
import {
  annualToMonthlyRate,
  type DebtSimulation,
  formatRate,
} from './holdings'
import type { Debt, Investment } from './http/holdings'

const joined = (parts: (string | null)[]) => {
  const present = parts.filter((p): p is string => Boolean(p))
  return present.length > 0 ? present.join(' · ') : null
}

export function investmentOriginText(investment: Investment): string | null {
  return joined([investment.institution, investment.issuer])
}

export function investmentDetailsText(investment: Investment): string | null {
  return joined([
    investment.rateLabel,
    investment.dueDate ? `vence em ${formatDate(investment.dueDate)}` : null,
  ])
}

export function debtOriginText(debt: Debt): string | null {
  return joined([
    debt.institution,
    debt.contractedOn
      ? `contratado em ${formatShortMonth(debt.contractedOn)}`
      : null,
  ])
}

export function debtProgressText(debt: Debt): string | null {
  if (debt.paidInstallments !== null && debt.totalInstallments !== null) {
    return `${debt.paidInstallments} de ${debt.totalInstallments} parcelas`
  }
  const remaining = debt.remainingInstallments
  if (remaining === null) return null
  return remaining === 1 ? 'Falta 1 parcela' : `Faltam ${remaining} parcelas`
}

export function debtOptionLabel(debt: Debt): string {
  return debt.institution ? `${debt.name} (${debt.institution})` : debt.name
}

/** O CET é ao ano; ao mês é como dá para comparar com a parcela. */
export function annualRateText(annualRate: number): string {
  return `${formatRate(annualRate)} a.a. (${formatRate(annualToMonthlyRate(annualRate))} a.m.)`
}

export function summaryCostText(summary: {
  annualRate: number | null
  monthlyRate: number | null
}): string {
  if (summary.annualRate === null || summary.monthlyRate === null)
    return 'Sem CET informado'
  return `${formatRate(summary.monthlyRate)} a.m. (${formatRate(summary.annualRate)} a.a.)`
}

export function overdueText(count: number | null): string | null {
  if (!count) return null
  return count === 1 ? '1 parcela atrasada' : `${count} parcelas atrasadas`
}

export function monthsSavedText(months: number): string {
  return months === 1 ? '1 mês' : `${months} meses`
}

/** Por que o simulador não mostra resultado: dica (campo vazio) ou erro. */
export function simulationProblem(
  simulation: Exclude<DebtSimulation, { kind: 'ok' }>,
  extra: string,
): { tone: 'hint' | 'error'; text: string } {
  switch (simulation.kind) {
    case 'invalid-extra':
      return extra.trim() === ''
        ? {
            tone: 'hint',
            text: 'Digite quanto pagaria a mais por mês para comparar.',
          }
        : { tone: 'error', text: 'Valor inválido: use um valor como 300,00.' }
    case 'invalid-rate':
      return { tone: 'error', text: 'Juros inválidos: use um número como 1,5.' }
    case 'missing-rate':
      return {
        tone: 'error',
        text: 'Informe os juros ao mês: este empréstimo foi lançado à mão.',
      }
    case 'payment-below-interest':
      return {
        tone: 'error',
        text: 'A parcela não cobre os juros do mês: com esses números o saldo não diminui.',
      }
  }
}
