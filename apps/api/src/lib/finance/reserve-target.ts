import type { Activity, Household } from '@myfinances/core/onboarding'

/** STABLE_INCOME e SALARIED vinham do onboarding antigo; ficam no tipo para relatórios já gerados. */
export type ReserveReason =
  | 'STABLE_INCOME'
  | 'SALARIED'
  | 'VARIABLE_INCOME'
  | 'DEFAULT'
  | 'DEPENDENTS'
  | 'SUPPORTS_FAMILY'

const MAX_MONTHS = 12
const DEFAULT_MONTHS = 6
const VARIABLE_INCOME: readonly Activity[] = ['FREELANCE', 'OWN_BUSINESS']

/**
 * Reserva de emergência em meses de gasto essencial, pelas respostas do
 * onboarding: 6, ou 12 com renda variável (freelance ou negócio próprio);
 * mais um mês por dependente e um por ajudar a família; até 12.
 */
export function reserveTargetMonths(input: {
  activities: Activity[] | null
  household: Household | null
  dependentsCount: number | null
}): { months: number; reasons: ReserveReason[] } {
  const variable = input.activities?.some((a) => VARIABLE_INCOME.includes(a)) ?? false
  const reasons: ReserveReason[] = [variable ? 'VARIABLE_INCOME' : 'DEFAULT']
  let months = variable ? MAX_MONTHS : DEFAULT_MONTHS
  const dependents = input.dependentsCount ?? 0
  if (dependents > 0) {
    months += dependents
    reasons.push('DEPENDENTS')
  }
  if (input.household === 'SUPPORTS_FAMILY') {
    months += 1
    reasons.push('SUPPORTS_FAMILY')
  }
  return { months: Math.min(MAX_MONTHS, months), reasons }
}

/** Alvo em reais: meses × gasto essencial; sem gasto, meses × renda informada (estimativa). */
export function reserveAmount(input: {
  months: number
  essentialMedianCents: number
  estimatedIncomeCents: number | null
}): { targetCents: number | null; estimated: boolean } {
  if (input.essentialMedianCents > 0) {
    return { targetCents: input.months * input.essentialMedianCents, estimated: false }
  }
  if (input.estimatedIncomeCents === null) return { targetCents: null, estimated: false }
  return { targetCents: input.months * input.estimatedIncomeCents, estimated: true }
}
