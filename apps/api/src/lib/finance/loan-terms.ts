/** Taxa ao mês equivalente a uma taxa ao ano (juros compostos). */
export function annualToMonthlyRate(annualRate: number): number {
  return (1 + annualRate) ** (1 / 12) - 1
}

/**
 * Parcela mensal do contrato: a que a Pluggy manda, ou a da tabela PRICE pelo
 * saldo, CET e meses restantes. Contrato que não é mensal não tem.
 */
export function monthlyPaymentCents(loan: {
  periodicity: string | null
  amortization: string | null
  nextInstallmentCents: number | null
  outstandingBalanceCents: number
  annualRate: number | null
  remainingMonths: number | null
}): number | null {
  if (loan.periodicity !== 'MONTHLY') return null
  if (loan.nextInstallmentCents) return loan.nextInstallmentCents
  const n = loan.remainingMonths
  if (loan.amortization !== 'PRICE' || loan.annualRate === null || !n || n <= 0) return null
  const rate = annualToMonthlyRate(loan.annualRate)
  if (rate === 0) return Math.round(loan.outstandingBalanceCents / n)
  return Math.round((loan.outstandingBalanceCents * rate) / (1 - (1 + rate) ** -n))
}

/** Parcelas pagas e restantes, só quando as duas contagens são em meses e batem. */
export function installmentProgress(loan: {
  remainingMonths: number | null
  totalMonths: number | null
}): { paid: number; total: number; remaining: number } | null {
  const { remainingMonths: remaining, totalMonths: total } = loan
  if (remaining === null || total === null || remaining > total) return null
  return { paid: total - remaining, total, remaining }
}

const percent = (value: number) => `${String(value).replace('.', ',')}%`

/** "100% do CDI", "IPCA + 6,2% a.a.": a taxa contratada do investimento. */
export function rateLabel(rate: number | null, rateType: string | null): string | null {
  if (rate === null || rateType === null) return null
  switch (rateType) {
    case 'CDI':
      return `${percent(rate)} do CDI`
    case 'SELIC':
      return `${percent(rate)} da Selic`
    case 'IPCA':
      return `IPCA + ${percent(rate)} a.a.`
    case 'PRE_FIXADO':
    case 'PREFIXADO':
      return `${percent(rate)} a.a.`
    default:
      return null
  }
}
