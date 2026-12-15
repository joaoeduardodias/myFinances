import { getApi } from './client'

export interface Investment {
  id: string
  name: string
  /** Banco da conexão, quando conhecido. */
  institution: string | null
  issuer: string | null
  subtype: string | null
  balanceCents: number
  investedCents: number | null
  /** "100% do CDI", "IPCA + 6% a.a.". */
  rateLabel: string | null
  dueDate: string | null
}

export interface Debt {
  id: string
  source: 'PLUGGY' | 'MANUAL'
  name: string
  institution: string | null
  balanceCents: number | null
  /** Lançado à mão: parcela × parcelas que faltam, sem juros. */
  balanceEstimated: boolean
  /** CET ao ano, em fração. */
  annualRate: number | null
  monthlyPaymentCents: number | null
  paidInstallments: number | null
  totalInstallments: number | null
  remainingInstallments: number | null
  /** `YYYY-MM` da última parcela. */
  endsOn: string | null
  /** `YYYY-MM` da contratação. */
  contractedOn: string | null
  overdueInstallments: number | null
  /** Descontado em folha: já vem abatido do salário. */
  payrollDeduction: boolean
}

export async function listInvestments() {
  const { investments } = await getApi()
    .get('investments')
    .json<{ investments: Investment[] }>()
  return investments
}

export async function listDebts() {
  const { debts } = await getApi().get('debts').json<{ debts: Debt[] }>()
  return debts
}
