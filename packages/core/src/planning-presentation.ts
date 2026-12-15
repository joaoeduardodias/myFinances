import { formatBRL } from './format'
import type { Dashboard } from './http/dashboard'
import type { CategoryLimits } from './http/limits'
import type { IsoDate } from './types'

export type LimitTone = 'ok' | 'warning' | 'over'

const WARNING_SHARE = 0.9
const PACE_MIN_SHARE = 0.5

export interface PlanningSummary {
  plannedIncomeCents: number | null
  /** Tetos ativos mais as parcelas das dívidas fora da folha. */
  budgetedCents: number
  /** `null` sem renda prevista. */
  marginCents: number | null
  limitsSpentCents: number
  limitsTotalCents: number
  /** Gasto nas categorias com teto ÷ soma dos tetos; `null` sem teto ativo. */
  usedShare: number | null
}

export function planningSummary(data: CategoryLimits): PlanningSummary {
  let limitsTotalCents = 0
  let limitsSpentCents = 0
  for (const limit of data.limits) {
    if (limit.status !== 'ACTIVE' || limit.limitCents === null) continue
    limitsTotalCents += limit.limitCents
    limitsSpentCents += limit.spentCents
  }
  const budgetedCents = limitsTotalCents + data.debtInstallmentsCents
  return {
    plannedIncomeCents: data.plannedIncomeCents,
    budgetedCents,
    marginCents:
      data.plannedIncomeCents === null
        ? null
        : data.plannedIncomeCents - budgetedCents,
    limitsSpentCents,
    limitsTotalCents,
    usedShare:
      limitsTotalCents > 0 ? limitsSpentCents / limitsTotalCents : null,
  }
}

/** Margem negativa aparece como o que falta. */
export function marginText(marginCents: number): string {
  return marginCents < 0
    ? `Faltam ${formatBRL(-marginCents)}`
    : formatBRL(marginCents)
}

export function limitTone(spentCents: number, limitCents: number): LimitTone {
  if (spentCents > limitCents) return 'over'
  return spentCents >= WARNING_SHARE * limitCents ? 'warning' : 'ok'
}

export function limitStatusText(
  spentCents: number,
  limitCents: number,
): string | null {
  return spentCents > limitCents
    ? `Passou ${formatBRL(spentCents - limitCents)}`
    : null
}

/**
 * Gasto à frente do ritmo do mês (teto × dias passados ÷ dias do mês), com
 * pelo menos metade do teto já gasta. Teto estourado já tem o seu aviso.
 */
export function isPaceHigh(input: {
  spentCents: number
  limitCents: number
  daysElapsed: number
  daysInMonth: number
}): boolean {
  const { spentCents, limitCents, daysElapsed, daysInMonth } = input
  if (spentCents > limitCents) return false
  if (spentCents < PACE_MIN_SHARE * limitCents) return false
  return spentCents * daysInMonth > limitCents * daysElapsed
}

export function paceText(day: number): string {
  return `Ritmo alto para o dia ${day}`
}

export interface DueTimelineItem {
  key: string
  kind: 'BILL' | 'RECURRENCE' | 'INCOME'
  date: IsoDate
  description: string
  /** Saída negativa, recebimento positivo. */
  amountCents: number
}

/** O "A pagar" até o próximo recebimento, em ordem de data, e o recebimento no fim. */
export function dueTimeline(
  dashboard: Pick<Dashboard, 'payables' | 'nextIncome'>,
): DueTimelineItem[] {
  const items: DueTimelineItem[] = dashboard.payables
    .map((p) => ({
      key: `${p.kind}:${p.refId}:${p.dueDate}`,
      kind: p.kind,
      date: p.dueDate,
      description: p.description,
      amountCents: -p.amountCents,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const income = dashboard.nextIncome
  if (income) {
    items.push({
      key: `INCOME:${income.recurrenceId}`,
      kind: 'INCOME',
      date: income.date,
      description: income.description,
      amountCents: income.amountCents,
    })
  }
  return items
}
