import {
  arrivalText,
  formatBRL,
  getApiErrorMessage,
  goalScenarios,
} from '@myfinances/core'
import { type SavingsGoal, updateGoal } from '@myfinances/core/http/goals'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { FormError } from '@/components/form-error'

import { invalidateGoals } from './goal-ui'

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
  const [error, setError] = useState<string | null>(null)
  const use = useMutation({
    mutationFn: (monthlyCents: number) => updateGoal(goal.id, { monthlyCents }),
    onMutate: () => setError(null),
    onSuccess: () => invalidateGoals(queryClient),
    onError: async (e) =>
      setError(
        await getApiErrorMessage(e, 'Não foi possível atualizar o aporte.'),
      ),
  })

  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-5">
      <Text
        accessibilityRole="header"
        className="font-label-strong text-base text-foreground"
      >
        Cenários
      </Text>
      {goalScenarios(goal, currentMonth, freeSurplusCents).map((s) => (
        <View
          key={s.key}
          accessibilityLabel={TITLES[s.key]}
          className="gap-1 rounded-lg border border-border p-3"
        >
          <Text className="font-label-strong text-sm text-foreground">
            {TITLES[s.key]}
          </Text>
          <Text className="font-label-strong text-sm text-foreground">{`${formatBRL(s.monthlyCents)}/mês`}</Text>
          <Text className="font-label text-sm text-muted-foreground">
            {arrivalText(s.monthsLeft, currentMonth)}
          </Text>
          {s.interestCents !== null && s.interestCents > 0 ? (
            <Text className="font-label text-sm text-muted-foreground">{`+${formatBRL(s.interestCents)} de rendimento`}</Text>
          ) : null}
          {s.key !== 'A' ? (
            <ActionButton
              label="Usar este"
              disabled={use.isPending}
              onPress={() => use.mutate(s.monthlyCents)}
            />
          ) : null}
        </View>
      ))}
      <FormError message={error} />
    </View>
  )
}
