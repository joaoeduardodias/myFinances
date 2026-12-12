import {
  formatBRL,
  formatShortMonth,
  GOAL_CATEGORY_LABELS,
  GOAL_PACE_LABELS,
  goalOriginText,
  goalPace,
  goalProgressPercent,
} from '@myfinances/core'
import type { SavingsGoal } from '@myfinances/core/http/goals'
import { Link } from 'react-router-dom'

import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

import { GOAL_CATEGORY_ICONS, ProgressBar, percentText } from './goal-utils'

export function GoalCard({
  goal,
  currentMonth,
}: {
  goal: SavingsGoal
  currentMonth: string
}) {
  const Icon = GOAL_CATEGORY_ICONS[goal.category]
  const percent = goalProgressPercent(goal)
  const completed = goal.status === 'COMPLETED'

  return (
    <li aria-label={goal.name}>
      <Card className={cn('gap-3 px-5 py-4', completed && 'opacity-80')}>
        <Link
          to={`/metas/${goal.id}`}
          className="flex flex-col gap-3 focus-visible:outline-none"
        >
          <div className="flex items-center gap-3">
            <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-primary text-xs font-semibold uppercase tracking-wide">
                {GOAL_CATEGORY_LABELS[goal.category]}
              </p>
              <p
                className={cn(
                  'truncate font-semibold',
                  completed && 'line-through',
                )}
              >
                {goal.name}
              </p>
            </div>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-muted-foreground text-xs">Guardado</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatBRL(goal.savedCents)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-muted-foreground text-xs">{`Meta: ${formatBRL(goal.targetCents)}`}</p>
              <p className="text-primary font-semibold tabular-nums">
                {percentText(percent)}
              </p>
            </div>
          </div>
          <ProgressBar value={percent} label={`Progresso de ${goal.name}`} />
          {completed ? (
            <p className="text-primary text-sm font-medium">
              {goal.completedAt
                ? `Concluída em ${formatShortMonth(goal.completedAt.slice(0, 7))}`
                : 'Concluída'}
            </p>
          ) : (
            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
              <span>{goalOriginText(goal)}</span>
              <span>{`${formatBRL(goal.monthlyCents)}/mês`}</span>
              <span>
                {goal.deadlineMonth
                  ? `Prazo: ${formatShortMonth(goal.deadlineMonth)}`
                  : 'Sem prazo'}
              </span>
              <span className="font-medium">
                {goal.status === 'PAUSED'
                  ? 'Pausada'
                  : GOAL_PACE_LABELS[goalPace(goal, currentMonth)]}
              </span>
            </div>
          )}
        </Link>
      </Card>
    </li>
  )
}
