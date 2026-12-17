import type { IncomeType } from '@myfinances/core/onboarding'

export type ReserveReason = 'STABLE_INCOME' | 'SALARIED' | 'VARIABLE_INCOME' | 'DEFAULT' | 'DEPENDENTS'

const MAX_MONTHS = 12

const BASE: Record<IncomeType, { months: number; reason: ReserveReason }> = {
  PUBLIC_SERVANT: { months: 3, reason: 'STABLE_INCOME' },
  RETIRED: { months: 3, reason: 'STABLE_INCOME' },
  CLT: { months: 6, reason: 'SALARIED' },
  SELF_EMPLOYED: { months: 12, reason: 'VARIABLE_INCOME' },
  BUSINESS_OWNER: { months: 12, reason: 'VARIABLE_INCOME' },
  OTHER: { months: 6, reason: 'DEFAULT' },
}

/**
 * Reserva de emergência em meses de gasto essencial: pela forma de renda,
 * mais um mês por dependente, até 12. Sem resposta, 6 (o alvo de antes do perfil).
 */
export function reserveTargetMonths(input: {
  incomeType: IncomeType | null
  incomeVaries: boolean | null
  dependents: number
}): { months: number; reasons: ReserveReason[] } {
  const base = input.incomeType ? BASE[input.incomeType] : { months: 6, reason: 'DEFAULT' as const }
  // Só "Outro" pode subir por renda variável: autônomo e empresário já valem 12, e CLT nem vê a pergunta.
  const varies = input.incomeType === 'OTHER' && input.incomeVaries === true
  const start = varies ? { months: MAX_MONTHS, reason: 'VARIABLE_INCOME' as const } : base
  const reasons: ReserveReason[] = [start.reason]
  if (input.dependents > 0) reasons.push('DEPENDENTS')
  return { months: Math.min(MAX_MONTHS, start.months + input.dependents), reasons }
}
