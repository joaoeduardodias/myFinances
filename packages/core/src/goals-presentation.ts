import { formatShortMonth } from './format'
import { type GoalPace, monthAfter } from './goals'
import type { GoalCategory, GoalStatus, SavingsGoal } from './http/goals'

export const GOAL_CATEGORY_LABELS: Record<GoalCategory, string> = {
  TRAVEL: 'Viagens & Lazer',
  RESERVE: 'Reserva',
  ASSETS: 'Bens & Veículo',
  INVESTMENTS: 'Investimentos',
  OTHER: 'Outros',
}

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  ACTIVE: 'Em andamento',
  PAUSED: 'Pausada',
  COMPLETED: 'Concluída',
  ARCHIVED: 'Arquivada',
}

export const GOAL_PACE_LABELS: Record<GoalPace, string> = {
  ON_TRACK: 'No ritmo',
  BEHIND: 'Precisa de ajuste',
  NO_DEADLINE: 'Sem prazo',
}

export const SOURCES_MISSING_TEXT =
  'As fontes desta meta saíram da Pluggy. Ligue de novo.'

export const LINKED_CONTRIBUTION_TEXT =
  'O valor guardado desta meta vem da Pluggy: o aporte aparece quando o saldo for sincronizado. Aqui você só simula.'

export function goalOriginText(goal: SavingsGoal): string {
  if (goal.mode === 'MANUAL') return 'À mão'
  if (goal.sourcesMissing) return SOURCES_MISSING_TEXT
  return goal.sources.map((s) => s.name).join(' · ')
}

export function goalProgressPercent(
  goal: Pick<SavingsGoal, 'savedCents' | 'targetCents'>,
): number {
  if (goal.targetCents <= 0) return 100
  return Math.min(
    100,
    Math.round((goal.savedCents / goal.targetCents) * 1000) / 10,
  )
}

export function arrivalText(
  monthsLeft: number | null,
  currentMonth: string,
): string {
  if (monthsLeft === null) return 'Não chega nesse ritmo'
  if (monthsLeft === 0) return 'Meta alcançada'
  const unit = monthsLeft === 1 ? 'mês' : 'meses'
  return `${formatShortMonth(monthAfter(currentMonth, monthsLeft))} (${monthsLeft} ${unit})`
}

/** Share of the free surplus a planned deposit takes; null when there is no surplus to compare. */
export function viabilityText(
  monthlyCents: number,
  freeSurplusCents: number | null,
): string | null {
  if (freeSurplusCents === null) return null
  if (freeSurplusCents <= 0)
    return 'Sua sobra livre já está toda planejada em outras metas.'
  return `Esse aporte usa ${Math.round((monthlyCents / freeSurplusCents) * 100)}% da sua sobra livre.`
}
