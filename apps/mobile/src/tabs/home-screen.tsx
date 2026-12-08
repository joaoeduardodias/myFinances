import { dashboardQuery, formatBRL } from '@myfinances/core'
import { useQuery } from '@tanstack/react-query'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'

import { SubmitButton } from '@/components/submit-button'

function CenteredMessage({ children }: { children: string }) {
  return (
    <Text className="text-center font-label text-base text-muted-foreground">
      {children}
    </Text>
  )
}

/** Provisional Home: balances per bank, until the real Home arrives. */
export function HomeScreen() {
  const { data, isPending, isError, refetch } = useQuery(dashboardQuery())

  let content: React.ReactNode
  if (isPending) {
    content = (
      <View className="items-center gap-3">
        <ActivityIndicator />
        <CenteredMessage>Carregando suas contas…</CenteredMessage>
      </View>
    )
  } else if (isError) {
    content = (
      <View className="gap-4">
        <Text
          accessibilityRole="alert"
          className="text-center font-label text-base text-foreground"
        >
          Não foi possível carregar suas contas.
        </Text>
        <SubmitButton label="Tentar de novo" onPress={() => refetch()} />
      </View>
    )
  } else if (data.banks.groups.length === 0) {
    content = <CenteredMessage>Nenhuma conta conectada ainda.</CenteredMessage>
  } else {
    content = (
      <View className="gap-6">
        <Text className="font-display text-3xl text-foreground">
          {formatBRL(data.banks.totalCents)}
        </Text>
        {data.banks.groups.map((group) => (
          <View key={group.key} className="gap-2">
            <Text className="font-label-strong text-base text-foreground">
              {group.name}
            </Text>
            {group.accounts.map((account) => (
              <View
                key={account.id}
                className="flex-row items-center justify-between"
              >
                <Text className="font-label text-base text-muted-foreground">
                  {account.name}
                </Text>
                <Text className="font-label-strong text-base text-foreground">
                  {formatBRL(account.balanceCents)}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    )
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-6 px-6 py-12"
    >
      <Text
        accessibilityRole="header"
        className="font-display text-2xl text-foreground"
      >
        Início
      </Text>
      {content}
    </ScrollView>
  )
}
