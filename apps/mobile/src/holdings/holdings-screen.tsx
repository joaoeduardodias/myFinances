import { HOLDINGS_QUERY_KEYS } from '@myfinances/core'
import { listDebts } from '@myfinances/core/http/holdings'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'

import { DebtCard } from './debt-card'
import { DebtsSummary } from './debts-summary'
import { InvestmentsSection } from './investments-section'
import { PayoffSimulator } from './payoff-simulator'

export function HoldingsScreen() {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const debts = useQuery({ queryKey: ['debts'], queryFn: listDebts })

  async function refresh() {
    setRefreshing(true)
    try {
      await Promise.all(
        HOLDINGS_QUERY_KEYS.map((key) =>
          queryClient.refetchQueries({ queryKey: [key] }),
        ),
      )
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <ScrollView
      testID="holdings-scroll"
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <View className="gap-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          hitSlop={8}
          onPress={() => router.back()}
          className="min-h-11 justify-center self-start"
        >
          <Text className="font-label-strong text-sm text-primary">Voltar</Text>
        </Pressable>
        <Text
          accessibilityRole="header"
          className="font-display text-2xl text-foreground"
        >
          Patrimônio e dívidas
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Investimentos e contratos que chegam pela Pluggy, mais os empréstimos
          lançados à mão.
        </Text>
      </View>

      <InvestmentsSection />

      {debts.isPending ? <ActivityIndicator /> : null}
      {debts.isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar as dívidas.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void debts.refetch()}
          />
        </View>
      ) : null}
      {debts.data?.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhuma dívida: sem contratos na Pluggy nem empréstimos lançados à
          mão.
        </Text>
      ) : null}
      {debts.data && debts.data.length > 0 ? (
        <>
          <DebtsSummary debts={debts.data} />
          <PayoffSimulator debts={debts.data} />
          {debts.data.map((debt) => (
            <DebtCard key={debt.id} debt={debt} />
          ))}
        </>
      ) : null}
    </ScrollView>
  )
}
