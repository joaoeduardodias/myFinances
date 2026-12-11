import type { Debt, Investment } from './http/holdings'
import { parseReaisToCents } from './money'

/** Simulação que passa disso é tratada como "não termina". */
const MAX_PAYOFF_MONTHS = 600

export const HOLDINGS_QUERY_KEYS = ['investments', 'debts'] as const

export function investmentsSummary(investments: Investment[]) {
  return {
    count: investments.length,
    balanceCents: investments.reduce((sum, i) => sum + i.balanceCents, 0),
    investedCents: investments.reduce(
      (sum, i) => sum + (i.investedCents ?? 0),
      0,
    ),
  }
}

/** Taxa ao mês equivalente a uma taxa ao ano (juros compostos). */
export function annualToMonthlyRate(annualRate: number): number {
  return (1 + annualRate) ** (1 / 12) - 1
}

/**
 * Dívida total (saldos conhecidos), comprometimento mensal (parcelas mensais)
 * e custo médio ponderado pelo saldo, só dos contratos com CET.
 */
export function debtsSummary(debts: Debt[]) {
  let balanceCents = 0
  let monthlyCents = 0
  let ratedBalance = 0
  let weightedRate = 0
  for (const debt of debts) {
    balanceCents += debt.balanceCents ?? 0
    monthlyCents += debt.monthlyPaymentCents ?? 0
    if (debt.annualRate !== null && debt.balanceCents) {
      ratedBalance += debt.balanceCents
      weightedRate += debt.annualRate * debt.balanceCents
    }
  }
  const annualRate = ratedBalance > 0 ? weightedRate / ratedBalance : null
  return {
    count: debts.length,
    balanceCents,
    monthlyCents,
    annualRate,
    monthlyRate: annualRate === null ? null : annualToMonthlyRate(annualRate),
    hasEstimate: debts.some((d) => d.balanceEstimated),
  }
}

const percentFormat = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** 0.0525 → "5,25%". */
export function formatRate(rate: number): string {
  return `${percentFormat.format(rate * 100)}%`
}

/** Quanto valem hoje `n` parcelas iguais a essa taxa ao mês. */
export function presentValueCents(
  paymentCents: number,
  monthlyRate: number,
  n: number,
): number {
  if (monthlyRate === 0) return paymentCents * n
  return Math.round(
    (paymentCents * (1 - (1 + monthlyRate) ** -n)) / monthlyRate,
  )
}

/**
 * Mês a mês: juros sobre o saldo, depois a parcela (a última é o que sobrar).
 * Null quando a parcela não cobre os juros ou passa de 600 meses.
 */
export function simulatePayoff(input: {
  balanceCents: number
  monthlyRate: number
  paymentCents: number
}): { months: number; interestCents: number } | null {
  let balance = input.balanceCents
  let months = 0
  let interestCents = 0
  while (balance > 0) {
    if (months >= MAX_PAYOFF_MONTHS) return null
    const interest = Math.round(balance * input.monthlyRate)
    if (input.paymentCents <= interest || input.paymentCents <= 0) return null
    balance += interest
    balance -= Math.min(input.paymentCents, balance)
    interestCents += interest
    months += 1
  }
  return { months, interestCents }
}

function addMonths(month: string, count: number): string {
  const index =
    Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

export type PayoffScenario = {
  months: number
  interestCents: number
  endsOn: string
}

export type PayoffComparison =
  | {
      kind: 'ok'
      normal: PayoffScenario
      faster: PayoffScenario
      savedInterestCents: number
      monthsSaved: number
    }
  | { kind: 'payment-below-interest' }

/** Pagando normal × pagando um extra todo mês, a partir do mês que vem. */
export function compareDebtPayoff(input: {
  balanceCents: number
  monthlyRate: number
  paymentCents: number
  extraCents: number
  thisMonth: string
}): PayoffComparison {
  const scenario = (paymentCents: number): PayoffScenario | null => {
    const result = simulatePayoff({ ...input, paymentCents })
    return result
      ? { ...result, endsOn: addMonths(input.thisMonth, result.months) }
      : null
  }
  const normal = scenario(input.paymentCents)
  const faster = scenario(input.paymentCents + input.extraCents)
  if (!normal || !faster) return { kind: 'payment-below-interest' }
  return {
    kind: 'ok',
    normal,
    faster,
    savedInterestCents: normal.interestCents - faster.interestCents,
    monthsSaved: normal.months - faster.months,
  }
}

/** "1,5" → 0.015. Aceita vírgula ou ponto; fora de 0 a 100% (exclusive) é inválido. */
export function parsePercent(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value < 100 ? value / 100 : null
}

/**
 * Contratos que dá para simular: com parcela mensal e saldo conhecido, ou
 * lançados à mão com as parcelas que faltam (o saldo sai do valor presente).
 */
export function simulableDebts(debts: Debt[]): Debt[] {
  return debts.filter(
    (debt) =>
      debt.monthlyPaymentCents !== null &&
      (debt.source === 'MANUAL'
        ? debt.remainingInstallments !== null
        : debt.balanceCents !== null),
  )
}

export type DebtSimulation =
  | PayoffComparison
  | { kind: 'invalid-extra' }
  | { kind: 'invalid-rate' }
  | { kind: 'missing-rate' }

/**
 * O simulador a partir do que foi digitado: extra em reais e juros ao mês em
 * %. Juros em branco usam o CET do contrato; o lançado à mão não tem e pede.
 */
export function simulateDebt(
  debt: Debt,
  form: { extra: string; rate: string },
  thisMonth: string,
): DebtSimulation {
  const extraCents = parseReaisToCents(form.extra)
  if (extraCents === null) return { kind: 'invalid-extra' }
  let monthlyRate: number
  if (form.rate.trim() === '') {
    if (debt.annualRate === null) return { kind: 'missing-rate' }
    monthlyRate = annualToMonthlyRate(debt.annualRate)
  } else {
    const typed = parsePercent(form.rate)
    if (typed === null) return { kind: 'invalid-rate' }
    monthlyRate = typed
  }
  const paymentCents = debt.monthlyPaymentCents ?? 0
  const balanceCents =
    debt.source === 'MANUAL'
      ? presentValueCents(
          paymentCents,
          monthlyRate,
          debt.remainingInstallments ?? 0,
        )
      : (debt.balanceCents ?? 0)
  return compareDebtPayoff({
    balanceCents,
    monthlyRate,
    paymentCents,
    extraCents,
    thisMonth,
  })
}
