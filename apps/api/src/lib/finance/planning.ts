import { findOccurrenceTx, type ProjectionRecurrence, type ProjectionTx } from './projection'
import { expectedDates } from './recurrence-schedule'

function monthBounds(month: string): { first: string; last: string } {
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  return { first: `${month}-01`, last: `${month}-${String(lastDay).padStart(2, '0')}` }
}

/**
 * Renda prevista do mês pelos recorrentes de entrada: o que já chegou pelo
 * valor recebido, o resto pelo esperado. Fora da Pluggy não entra (nunca
 * chega ao saldo). `null` sem recorrente de entrada.
 */
export function plannedMonthIncome(input: {
  month: string
  recurrences: ProjectionRecurrence[]
  transactions: ProjectionTx[]
}): number | null {
  const incoming = input.recurrences.filter((r) => r.direction === 'IN' && r.kind !== 'EXTERNAL')
  if (incoming.length === 0) return null
  const { first, last } = monthBounds(input.month)
  let total = 0
  for (const rec of incoming) {
    // Cada transação cumpre uma ocorrência só.
    let available = input.transactions
    for (const date of expectedDates(rec, first, last)) {
      const tx = findOccurrenceTx(rec, date, available)
      if (tx) available = available.filter((t) => t !== tx)
      total += tx ? tx.amountCents : rec.expectedAmountCents
    }
  }
  return total
}
