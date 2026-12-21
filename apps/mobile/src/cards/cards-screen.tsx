import { currentBill, listCards } from '@myfinances/core/http/cards'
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

import { CardCycleForm } from './card-cycle-form'
import { CardFace } from './card-face'

export function CardsScreen() {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['cards'],
    queryFn: listCards,
  })

  async function refresh() {
    setRefreshing(true)
    try {
      await queryClient.refetchQueries({ queryKey: ['cards'] })
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <ScrollView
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
          Cartões
        </Text>
      </View>

      {isPending ? <ActivityIndicator accessibilityLabel="Carregando" /> : null}
      {isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar os cartões.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}
      {data ? (
        <>
          {data.cardsMissingCycle.map((card) => (
            <View
              key={card.id}
              className="gap-3 rounded-lg border border-border bg-card p-4"
            >
              <View className="gap-1">
                <Text className="font-label-strong text-base text-foreground">
                  {card.name}
                </Text>
                <Text className="font-label text-sm text-muted-foreground">
                  Informe os dias de fechamento e vencimento para ver as
                  faturas.
                </Text>
              </View>
              <CardCycleForm accountId={card.id} />
            </View>
          ))}
          {data.cards.map(({ account, bills }) => (
            <Pressable
              key={account.id}
              accessibilityRole="button"
              accessibilityLabel={account.name}
              onPress={() => router.push(`/card/${account.id}`)}
              className="active:opacity-80"
            >
              <CardFace account={account} bill={currentBill(bills)} />
            </Pressable>
          ))}
          {data.cards.length === 0 && data.cardsMissingCycle.length === 0 ? (
            <Text className="font-label text-sm text-muted-foreground">
              Nenhum cartão de crédito encontrado.
            </Text>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  )
}
