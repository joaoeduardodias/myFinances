import { getApi } from './client'

export type LimitStatus = 'NEW' | 'ACTIVE' | 'DECLINED'

export interface CategoryLimit {
  category: string
  status: LimitStatus
  limitCents: number | null
  proposedCents: number | null
  spentCents: number
}

export interface CategoryLimits {
  /** Mês de referência, `YYYY-MM`. */
  month: string
  limits: CategoryLimit[]
  /** Recebimentos do mês pelos recorrentes de entrada; `null` sem nenhum. */
  plannedIncomeCents: number | null
  /** Parcelas mensais das dívidas, sem as descontadas em folha. */
  debtInstallmentsCents: number
  daysElapsed: number
  daysInMonth: number
  /** Reserva de emergência contra o alvo do perfil; alvo `null` sem gasto essencial. */
  reserve: {
    savedCents: number
    targetMonths: number
    targetCents: number | null
    missingCents: number | null
  }
}

const path = (category: string) =>
  `category-limits/${encodeURIComponent(category)}`

export function getCategoryLimits() {
  return getApi().get('category-limits').json<CategoryLimits>()
}

export async function setCategoryLimit(category: string, limitCents: number) {
  await getApi().put(path(category), { json: { limitCents } })
}

/** Remove o limite ativo ou recusa a proposta (mesma rota). */
export async function declineCategoryLimit(category: string) {
  await getApi().delete(path(category))
}
