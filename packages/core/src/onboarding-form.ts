import { parseReaisToCents } from './money'
import { MAX_INCOME_CENTS } from './onboarding'

export interface ParsedIncome {
  cents: number | null
  error: string | null
}

/** Typed income: empty is "not typed"; same limits as the API. */
export function parseIncomeInput(text: string): ParsedIncome {
  if (text.trim() === '') return { cents: null, error: null }
  const cents = parseReaisToCents(text.trim().replace(/^R\$\s*/, ''))
  if (cents === null) {
    return { cents: null, error: 'Informe um valor válido, como 4.500,00.' }
  }
  if (cents > MAX_INCOME_CENTS) {
    return { cents: null, error: 'Informe um valor até R$ 1.000.000,00.' }
  }
  return { cents, error: null }
}
