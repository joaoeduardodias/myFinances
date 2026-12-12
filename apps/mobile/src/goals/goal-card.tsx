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
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'

import { GoalIcon, ProgressBar, percentText } from './goal-ui'

export function GoalCard({
  goal,
  currentMonth,
}: {
  goal: SavingsGoal
  currentMonth: string
}) {
  const percent = goalProgressPercent(goal)
  const completed = goal.status === 'COMPLETED'
  const footer = [
    goalOriginText(goal),
    `${formatBRL(goal.monthlyCents)}/mês`,
    goal.deadlineMonth
      ? `Prazo: ${formatShortMonth(goal.deadlineMonth)}`
      : 'Sem prazo',
    goal.status === 'PAUSED'
      ? 'Pausada'
      : GOAL_PACE_LABELS[goalPace(goal, currentMonth)],
  ].join(' · ')

  return (
    <Pressable
      testID="goal-card"
      accessibilityRole="button"
      accessibilityLabel={goal.name}
      onPress={() => router.push(`/goal/${goal.id}`)}
      className={`gap-3 rounded-xl border border-border bg-card p-5 active:opacity-80 ${completed ? 'opacity-80' : ''}`}
    >
      <View className="flex-row items-center gap-3">
        <GoalIcon category={goal.category} />
        <View className="flex-1">
          <Text className="font-label-strong text-xs uppercase tracking-wider text-primary">
            {GOAL_CATEGORY_LABELS[goal.category]}
          </Text>
          <Text
            className={`font-label-strong text-base text-foreground ${completed ? 'line-through' : ''}`}
          >
            {goal.name}
          </Text>
        </View>
      </View>
      <View className="flex-row items-end justify-between">
        <View>
          <Text className="font-label text-xs text-muted-foreground">
            Guardado
          </Text>
          <Text className="font-display text-lg text-foreground">
            {formatBRL(goal.savedCents)}
          </Text>
        </View>
        <View className="items-end">
          <Text className="font-label text-xs text-muted-foreground">{`Meta: ${formatBRL(goal.targetCents)}`}</Text>
          <Text className="font-label-strong text-base text-primary">
            {percentText(percent)}
          </Text>
        </View>
      </View>
      <ProgressBar value={percent} label={`Progresso de ${goal.name}`} />
      <Text className="font-label text-sm text-muted-foreground">
        {completed
          ? goal.completedAt
            ? `Concluída em ${formatShortMonth(goal.completedAt.slice(0, 7))}`
            : 'Concluída'
          : footer}
      </Text>
    </Pressable>
  )
}
