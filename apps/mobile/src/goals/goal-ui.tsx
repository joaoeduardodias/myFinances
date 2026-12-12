import Ionicons from '@expo/vector-icons/Ionicons'
import type { GoalCategory } from '@myfinances/core/http/goals'
import { listGoals } from '@myfinances/core/http/goals'
import { themes } from '@myfinances/tokens'
import { type QueryClient, useQuery } from '@tanstack/react-query'
import type { ComponentProps } from 'react'
import { Pressable, Text, View } from 'react-native'

import { useTheme } from '@/theme/theme-provider'

type IconName = ComponentProps<typeof Ionicons>['name']

export const GOAL_CATEGORY_ICONS: Record<GoalCategory, IconName> = {
  TRAVEL: 'airplane-outline',
  RESERVE: 'shield-checkmark-outline',
  ASSETS: 'car-outline',
  INVESTMENTS: 'trending-up-outline',
  OTHER: 'shapes-outline',
}

const percentFormat = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
})

export const percentText = (value: number) => `${percentFormat.format(value)}%`

/** Cents as the text a money field accepts ("1600,00"). */
export const centsToInput = (cents: number) =>
  (cents / 100).toFixed(2).replace('.', ',')

/** The goals list also carries the free surplus the screens compare deposits with. */
export const useGoalsList = () =>
  useQuery({ queryKey: ['goals'], queryFn: listGoals })

/** Goal writes change the list, the detail, the Início card and maybe the notices. */
export async function invalidateGoals(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['goals'] }),
    queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  ])
}

export function GoalIcon({
  category,
  size = 20,
}: {
  category: GoalCategory
  size?: number
}) {
  const { resolved } = useTheme()
  return (
    <View className="size-10 items-center justify-center rounded-lg bg-primary/10">
      <Ionicons
        name={GOAL_CATEGORY_ICONS[category]}
        size={size}
        color={themes[resolved].primary}
      />
    </View>
  )
}

export function ProgressBar({
  value,
  label,
}: {
  value: number
  label: string
}) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: value }}
      className="h-2 overflow-hidden rounded-full bg-muted"
    >
      <View
        className="h-full rounded-full bg-primary"
        style={{ width: `${value}%` }}
      />
    </View>
  )
}

export function BackLink({
  label = 'Voltar',
  onPress,
}: {
  label?: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      className="min-h-11 justify-center self-start"
    >
      <Text className="font-label-strong text-sm text-primary">{label}</Text>
    </Pressable>
  )
}
