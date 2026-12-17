import { dashboardQuery } from '@myfinances/core'
import { syncAll } from '@myfinances/core/http/dashboard'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { SubmitButton } from '@/components/submit-button'
import { AccountsCarousel } from './accounts-carousel'
import { AdvisorSummaryCard } from './advisor-summary-card'
import { FlowChart } from './flow-chart'
import { FlowSummary } from './flow-summary'
import { GoalsCard } from './goals-card'
import { HomeHeader } from './home-header'
import { NetWorthCard } from './net-worth-card'
import { OnboardingCard } from './onboarding-card'
import { PayablesCard } from './payables-card'
import { SpendCard } from './spend-card'

function CenteredMessage({ children }: { children: string }) {
  return (
    <Text className="text-center font-label text-base text-muted-foreground">
      {children}
    </Text>
  )
}

function Notice({ children }: { children: string }) {
  return (
    <View
      accessibilityRole="alert"
      className="rounded-lg border border-border bg-muted p-4"
    >
      <Text className="font-label text-sm text-muted-foreground">
        {children}
      </Text>
    </View>
  )
}

export function HomeScreen() {
  const queryClient = useQueryClient()
  const { data, isPending, isError, refetch } = useQuery(dashboardQuery())
  const [refreshing, setRefreshing] = useState(false)

  const sync = useMutation({
    mutationFn: (force: boolean) => syncAll(force),
    onSuccess: () =>
      Promise.all(
        ['dashboard', 'connections', 'transactions', 'transaction-review'].map(
          (key) => queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
    // The advisor summary may have changed with what the sync brought.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['advisor'] }),
    onError: (error) => console.warn('Failed to sync connections', error),
  })

  // One sync per mount (the guard keeps a re-render from repeating it).
  const started = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once; `sync` changes every render.
  useEffect(() => {
    if (started.current) return
    started.current = true
    sync.mutate(false)
  }, [])

  async function refresh() {
    setRefreshing(true)
    try {
      await Promise.all([
        queryClient.refetchQueries({ queryKey: ['dashboard'] }),
        queryClient.refetchQueries({ queryKey: ['connections'] }),
      ])
    } finally {
      setRefreshing(false)
    }
  }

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
  } else if (data.banks.groups.length === 0 && data.cards.items.length === 0) {
    content = <CenteredMessage>Nenhuma conta conectada ainda.</CenteredMessage>
  } else {
    content = (
      <View className="gap-4">
        <NetWorthCard data={data} />
        <AccountsCarousel banks={data.banks} cards={data.cards} />
        <AdvisorSummaryCard today={data.today} />
        <FlowSummary flow={data.flow} />
        <SpendCard data={data} />
        <FlowChart flow={data.flow} />
        <PayablesCard
          payables={data.payables}
          totalCents={data.payableTotalCents}
          today={data.today}
          windowEnd={data.windowEnd}
        />
        <GoalsCard />
      </View>
    )
  }

  return (
    <ScrollView
      testID="home-scroll"
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 px-6 py-12"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <HomeHeader syncing={sync.isPending} onSync={() => sync.mutate(true)} />
      <OnboardingCard />
      {data?.noIncomeConfigured ? (
        <Notice>
          Confirme seu salário em Recorrentes para a projeção ir até o próximo
          recebimento.
        </Notice>
      ) : null}
      {data && data.cardsMissingCycle.length > 0 ? (
        <Notice>
          {`Configure o ciclo de fatura em Cartões: ${data.cardsMissingCycle.map((c) => c.name).join(', ')}.`}
        </Notice>
      ) : null}
      {content}
    </ScrollView>
  )
}
