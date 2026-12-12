import { goalProgressPercent, homeGoals } from '@myfinances/core'
import { Link } from 'react-router-dom'

import {
  GOAL_CATEGORY_ICONS,
  ProgressBar,
  percentText,
  useGoalsList,
} from '@/components/goals/goal-utils'
import { useHideValues } from '@/components/hide-values'
import { Card } from '@/components/ui/card'

/** The three active goals with the nearest deadline; absent when there is none. */
export function GoalsCard() {
  const { money } = useHideValues()
  const { data } = useGoalsList()
  const goals = homeGoals(data?.goals ?? [])
  if (goals.length === 0) return null

  return (
    <Card
      role="region"
      aria-labelledby="home-goals-title"
      className="gap-4 px-6 py-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="home-goals-title"
          className="text-muted-foreground text-xs font-medium"
        >
          Metas em andamento
        </h2>
        <Link to="/metas" className="text-primary text-sm font-medium">
          Ver metas
        </Link>
      </div>
      <ul className="flex flex-col gap-4">
        {goals.map((goal) => {
          const Icon = GOAL_CATEGORY_ICONS[goal.category]
          const percent = goalProgressPercent(goal)
          return (
            <li
              key={goal.id}
              aria-label={goal.name}
              className="flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-medium">
                  <Icon className="text-primary size-4 shrink-0" aria-hidden />
                  <span className="truncate">{goal.name}</span>
                </span>
                <span className="text-primary font-semibold tabular-nums">
                  {percentText(percent)}
                </span>
              </div>
              <ProgressBar
                value={percent}
                label={`Progresso de ${goal.name}`}
              />
              <p className="text-muted-foreground text-xs tabular-nums">
                {`${money(goal.savedCents)} de ${money(goal.targetCents)}`}
              </p>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
