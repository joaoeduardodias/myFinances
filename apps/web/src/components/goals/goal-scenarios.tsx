import {
  arrivalText,
  formatBRL,
  getApiErrorMessage,
  goalScenarios,
} from '@myfinances/core'
import type { SavingsGoal } from '@myfinances/core/http/goals'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { updateGoal } from '@/http/goals'

import { invalidateGoals } from './goal-utils'

const TITLES = {
  A: 'Cenário A · Ritmo atual',
  B: 'Cenário B · No prazo',
  C: 'Cenário C · Com a sobra livre',
}

export function GoalScenarios({
  goal,
  currentMonth,
  freeSurplusCents,
}: {
  goal: SavingsGoal
  currentMonth: string
  freeSurplusCents: number | null
}) {
  const queryClient = useQueryClient()
  const use = useMutation({
    mutationFn: (monthlyCents: number) => updateGoal(goal.id, { monthlyCents }),
    onSuccess: async () => {
      await invalidateGoals(queryClient)
      toast.success('Aporte atualizado.')
    },
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(error, 'Não foi possível atualizar o aporte.'),
      ),
  })
  const scenarios = goalScenarios(goal, currentMonth, freeSurplusCents)

  return (
    <Card role="region" aria-label="Cenários" className="gap-3 px-6 py-5">
      <h2 className="font-semibold">Cenários</h2>
      <ul className="flex flex-col gap-2">
        {scenarios.map((s) => (
          <li
            key={s.key}
            aria-label={TITLES[s.key]}
            className="flex flex-col gap-1 rounded-lg border p-3 text-sm"
          >
            <p className="font-semibold">{TITLES[s.key]}</p>
            <div className="text-muted-foreground flex flex-wrap justify-between gap-x-4 gap-y-1">
              <span className="text-foreground font-medium">{`${formatBRL(s.monthlyCents)}/mês`}</span>
              <span>{arrivalText(s.monthsLeft, currentMonth)}</span>
              {s.interestCents !== null && s.interestCents > 0 && (
                <span>{`+${formatBRL(s.interestCents)} de rendimento`}</span>
              )}
            </div>
            {s.key !== 'A' && (
              <Button
                size="sm"
                variant="outline"
                className="mt-1 self-start"
                disabled={use.isPending}
                onClick={() => use.mutate(s.monthlyCents)}
              >
                Usar este
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
