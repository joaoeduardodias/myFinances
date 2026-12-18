import {
  getAdvisor,
  getAdvisorSuggestions,
  listSimulations,
} from '@myfinances/core/http/advisor'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { AdviceStyleChoice } from './advice-style-choice'
import { AdvisorChat } from './advisor-chat'
import { ProfileChips } from './profile-chips'
import { PurchaseSimulator, SIMULATIONS_KEY } from './purchase-simulator'
import { SimulationCard } from './simulation-card'

const REFRESHED_KEYS = [['advisor'], SIMULATIONS_KEY, ['advisor-suggestions']]

export function AdvisorScreen() {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const [simulatorOpen, setSimulatorOpen] = useState(false)
  const advisor = useQuery({ queryKey: ['advisor'], queryFn: getAdvisor })
  const simulations = useQuery({
    queryKey: SIMULATIONS_KEY,
    queryFn: listSimulations,
  })
  const suggestions = useQuery({
    queryKey: ['advisor-suggestions'],
    queryFn: getAdvisorSuggestions,
  })

  async function refresh() {
    setRefreshing(true)
    try {
      await Promise.all(
        REFRESHED_KEYS.map((queryKey) =>
          queryClient.refetchQueries({ queryKey }),
        ),
      )
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <ScrollView
      testID="advisor-scroll"
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <Text
        accessibilityRole="header"
        className="font-display text-2xl text-foreground"
      >
        Consultor
      </Text>
      {advisor.data ? <ProfileChips profile={advisor.data.profile} /> : null}
      {advisor.data ? (
        <AdviceStyleChoice saved={advisor.data.profile.adviceStyle} />
      ) : null}

      {simulatorOpen ? (
        <PurchaseSimulator />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Posso comprar…?"
          onPress={() => setSimulatorOpen(true)}
          className="min-h-11 justify-center self-start rounded-full bg-muted px-4"
        >
          <Text className="font-label-strong text-sm text-foreground">
            Posso comprar…?
          </Text>
        </Pressable>
      )}

      {(simulations.data?.simulations ?? []).map((simulation) => (
        <SimulationCard key={simulation.id} simulation={simulation} />
      ))}
      {simulations.isError ? (
        <Text className="font-label text-sm text-muted-foreground">
          Não foi possível carregar as simulações.
        </Text>
      ) : null}

      {advisor.data ? (
        <AdvisorChat
          data={advisor.data}
          suggestions={suggestions.data?.suggestions ?? []}
        />
      ) : advisor.isError ? (
        <Text
          accessibilityRole="alert"
          className="font-label text-base text-foreground"
        >
          Não foi possível carregar o consultor.
        </Text>
      ) : (
        <View className="items-center">
          <ActivityIndicator />
        </View>
      )}
    </ScrollView>
  )
}
