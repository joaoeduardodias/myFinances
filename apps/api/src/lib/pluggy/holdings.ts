import { z } from 'zod'

import type { IsoDate } from '@/lib/today'

import { pluggyDate } from './dates'

// Investimentos e empréstimos chegam do Meu Pluggy com campos nulos e unidades
// misturadas (conferido em 11/12/2026): cada item é validado e o inválido é
// descartado sem derrubar os outros.

const optionalNumber = z.number().nullish()
const optionalString = z.string().nullish()

const investmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  subtype: optionalString,
  issuer: optionalString,
  balance: z.number(),
  amountOriginal: optionalNumber,
  rate: optionalNumber,
  rateType: optionalString,
  dueDate: optionalString,
  status: optionalString,
})

const loanSchema = z.object({
  id: z.string(),
  productName: optionalString,
  type: optionalString,
  contractDate: optionalString,
  dueDate: optionalString,
  contractAmount: optionalNumber,
  CET: optionalNumber,
  installmentPeriodicity: optionalString,
  amortizationScheduled: optionalString,
  nextInstallmentAmount: optionalNumber,
  installments: z
    .object({
      contractRemainingNumber: optionalNumber,
      typeContractRemaining: optionalString,
      totalNumberOfInstallments: optionalNumber,
      typeNumberOfInstallments: optionalString,
      pastDueInstallments: optionalNumber,
    })
    .nullish(),
  payments: z.object({ contractOutstandingBalance: z.number() }),
})

export type InvestmentFields = {
  pluggyInvestmentId: string
  name: string
  type: string
  subtype: string | null
  issuer: string | null
  balanceCents: number
  investedCents: number | null
  rate: number | null
  rateType: string | null
  dueDate: IsoDate | null
  active: boolean
}

export type LoanFields = {
  pluggyLoanId: string
  productName: string
  type: string
  contractDate: IsoDate | null
  endsOn: IsoDate | null
  contractAmountCents: number | null
  outstandingBalanceCents: number
  annualRate: number | null
  periodicity: string | null
  amortization: string | null
  nextInstallmentCents: number | null
  remainingMonths: number | null
  totalMonths: number | null
  overdueInstallments: number | null
}

const cents = (value: number) => Math.round(value * 100)
const centsOrNull = (value: number | null | undefined) => (value == null ? null : cents(value))
const dateOrNull = (value: string | null | undefined) => (value ? pluggyDate(value) : null)

export function parsePluggyInvestment(raw: unknown): InvestmentFields | null {
  const parsed = investmentSchema.safeParse(raw)
  if (!parsed.success) return null
  const inv = parsed.data
  return {
    pluggyInvestmentId: inv.id,
    name: inv.name,
    type: inv.type,
    subtype: inv.subtype ?? null,
    issuer: inv.issuer ?? null,
    balanceCents: cents(inv.balance),
    investedCents: centsOrNull(inv.amountOriginal),
    rate: inv.rate ?? null,
    rateType: inv.rateType ?? null,
    dueDate: dateOrNull(inv.dueDate),
    // Resgatado (TOTAL_WITHDRAWAL) ou pendente não é patrimônio aplicado.
    active: inv.status == null || inv.status === 'ACTIVE',
  }
}

/** Contagem que só vale em meses: a Pluggy mistura MONTH, YEAR e DAY. */
function months(count: number | null | undefined, unit: string | null | undefined): number | null {
  return count != null && unit === 'MONTH' ? count : null
}

export function parsePluggyLoan(raw: unknown): LoanFields | null {
  const parsed = loanSchema.safeParse(raw)
  if (!parsed.success) return null
  const loan = parsed.data
  const installments = loan.installments
  return {
    pluggyLoanId: loan.id,
    productName: loan.productName ?? 'Empréstimo',
    type: loan.type ?? 'OUTROS',
    contractDate: dateOrNull(loan.contractDate),
    endsOn: dateOrNull(loan.dueDate),
    contractAmountCents: centsOrNull(loan.contractAmount),
    outstandingBalanceCents: cents(loan.payments.contractOutstandingBalance),
    annualRate: loan.CET ?? null,
    periodicity: loan.installmentPeriodicity ?? null,
    amortization: loan.amortizationScheduled ?? null,
    nextInstallmentCents: loan.nextInstallmentAmount ? cents(loan.nextInstallmentAmount) : null,
    remainingMonths: months(installments?.contractRemainingNumber, installments?.typeContractRemaining),
    totalMonths: months(installments?.totalNumberOfInstallments, installments?.typeNumberOfInstallments),
    overdueInstallments: installments?.pastDueInstallments ?? null,
  }
}

const REVOLVING_CREDIT = new Set(['CHEQUE_ESPECIAL', 'CONTA_GARANTIDA'])

/** Limite de crédito rotativo: o "saldo devedor" é o limite, e o uso já está no saldo da conta. */
export function isRevolvingCredit(type: string): boolean {
  return REVOLVING_CREDIT.has(type)
}
