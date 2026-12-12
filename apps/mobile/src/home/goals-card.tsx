import { goalProgressPercent, homeGoals } from '@myfinances/core'
import { useRouter } from 'expo-router'
import { Pressable, Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'
import {
  GoalIcon,
  ProgressBar,
  percentText,
  useGoalsList,
} from '@/goals/goal-ui'

import { SectionCard, SectionTitle } from './section-card'

/** The three active goals with the nearest deadline; absent when there is none. */
export function GoalsCard() {
  const router = useRouter()
  const { money } = useHideValues()
  const { data } = useGoalsList()
  const goals = homeGoals(data?.goals ?? [])
  if (goals.length === 0) return null

  return (
    <SectionCard testID="goals-card">
      <View className="flex-row items-center justify-between">
        <SectionTitle>Metas em andamento</SectionTitle>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver metas"
          hitSlop={8}
          onPress={() => router.push('/goals')}
          className="min-h-11 justify-center"
        >
          <Text className="font-label-strong text-sm text-primary">
            Ver metas
          </Text>
        </Pressable>
      </View>
      {goals.map((goal) => {
        const percent = goalProgressPercent(goal)
        return (
          <View
            key={goal.id}
            testID="home-goal"
            accessibilityLabel={goal.name}
            className="gap-2"
          >
            <View className="flex-row items-center gap-3">
              <GoalIcon category={goal.category} size={16} />
              <Text
                className="flex-1 font-label-strong text-sm text-foreground"
                numberOfLines={1}
              >
                {goal.name}
              </Text>
              <Text className="font-label-strong text-sm text-primary">
                {percentText(percent)}
              </Text>
            </View>
            <ProgressBar value={percent} label={`Progresso de ${goal.name}`} />
            <Text className="font-label text-xs text-muted-foreground">
              {`${money(goal.savedCents)} de ${money(goal.targetCents)}`}
            </Text>
          </View>
        )
      })}
    </SectionCard>
  )
}
