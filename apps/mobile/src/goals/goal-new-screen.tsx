import { goalPrefill } from '@myfinances/core'
import { createGoal } from '@myfinances/core/http/goals'
import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { ScrollView, Text, View } from 'react-native'

import { GoalForm } from './goal-form'
import { BackLink, invalidateGoals } from './goal-ui'

export function GoalNewScreen() {
  const queryClient = useQueryClient()
  const params = useLocalSearchParams<{ name?: string; deadline?: string }>()
  const prefill = goalPrefill(params.name, params.deadline)

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
    >
      <View className="gap-1">
        <BackLink onPress={() => router.back()} />
        <Text
          accessibilityRole="header"
          className="font-display text-2xl text-foreground"
        >
          Nova meta
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          O app calcula quando você chega e quanto guardar por mês. Ele só
          acompanha: não move dinheiro.
        </Text>
      </View>
      <GoalForm
        prefill={prefill}
        submitLabel="Criar meta"
        onSubmit={async (input) => {
          const { id } = await createGoal(input)
          await invalidateGoals(queryClient)
          router.replace(`/goal/${id}`)
        }}
      />
    </ScrollView>
  )
}
