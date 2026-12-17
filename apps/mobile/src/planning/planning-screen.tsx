import {
  formatBRL,
  getApiErrorMessage,
  marginText,
  planningSummary,
} from '@myfinances/core'
import { getDashboard } from '@myfinances/core/http/dashboard'
import {
  type CategoryLimit,
  type CategoryLimits,
  declineCategoryLimit,
  getCategoryLimits,
  setCategoryLimit,
} from '@myfinances/core/http/limits'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'

import { DueTimeline } from './due-timeline'
import { LimitCard } from './limit-card'
import { LimitEditSheet } from './limit-edit-sheet'
import { ReserveCard } from './reserve-card'

const LIMITS_KEY = ['category-limits']
const DASHBOARD_KEY = ['dashboard']

function Figure({
  label,
  value,
  negative,
}: {
  label: string
  value: string
  negative?: boolean
}) {
  return (
    <View className="flex-1 gap-0.5">
      <Text className="font-label text-xs text-muted-foreground">{label}</Text>
      <Text
        className={`font-label-strong text-base ${negative ? 'text-destructive' : 'text-foreground'}`}
      >
        {value}
      </Text>
    </View>
  )
}

function SummaryCard({ data }: { data: CategoryLimits }) {
  const summary = planningSummary(data)
  const usedPercent =
    summary.usedShare === null ? null : Math.round(summary.usedShare * 100)
  return (
    <View
      accessibilityLabel="Resumo do mês"
      className="gap-4 rounded-xl border border-border bg-card p-5"
    >
      <View className="flex-row gap-3">
        {summary.plannedIncomeCents === null ? (
          <View className="flex-1 gap-0.5">
            <Text className="font-label text-xs text-muted-foreground">
              Renda prevista
            </Text>
            <Text className="font-label-strong text-sm text-foreground">
              Cadastre o salário em Recorrentes
            </Text>
          </View>
        ) : (
          <Figure
            label="Renda prevista"
            value={formatBRL(summary.plannedIncomeCents)}
          />
        )}
        <Figure label="Orçado" value={formatBRL(summary.budgetedCents)} />
        {summary.marginCents !== null ? (
          <Figure
            label="Margem livre"
            value={marginText(summary.marginCents)}
            negative={summary.marginCents < 0}
          />
        ) : null}
      </View>
      <View className="gap-1.5">
        <View className="flex-row justify-between">
          <Text className="font-label text-xs text-muted-foreground">
            {`Dia ${data.daysElapsed} de ${data.daysInMonth}`}
          </Text>
          {usedPercent !== null ? (
            <Text className="font-label text-xs text-muted-foreground">
              {`${usedPercent}% dos tetos gasto`}
            </Text>
          ) : null}
        </View>
        <View className="h-2 overflow-hidden rounded-full bg-muted">
          <View
            className={`h-full ${usedPercent !== null && usedPercent > 100 ? 'bg-destructive' : 'bg-primary'}`}
            style={{ width: `${Math.min(100, usedPercent ?? 0)}%` }}
          />
        </View>
      </View>
    </View>
  )
}

function SectionHeader({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
    >
      {children}
    </Text>
  )
}

export function PlanningScreen() {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const [editing, setEditing] = useState<CategoryLimit | null>(null)
  const limits = useQuery({ queryKey: LIMITS_KEY, queryFn: getCategoryLimits })
  const dashboard = useQuery({ queryKey: DASHBOARD_KEY, queryFn: getDashboard })

  const mutate = useMutation({
    mutationFn: (run: () => Promise<void>) => run(),
    onSuccess: () =>
      Promise.all(
        // A parte "Tetos" da nota do relatório usa os tetos ativos.
        [LIMITS_KEY, ['reports']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
    onError: async (error) =>
      Alert.alert(
        'Planejamento',
        await getApiErrorMessage(
          error,
          'Não foi possível atualizar o teto. Tente novamente.',
        ),
      ),
  })
  const busy = mutate.isPending
  const set = (category: string, cents: number, onDone?: () => void) =>
    mutate.mutate(() => setCategoryLimit(category, cents), {
      onSuccess: onDone,
    })
  const clear = (category: string) =>
    mutate.mutate(() => declineCategoryLimit(category))

  async function refresh() {
    setRefreshing(true)
    try {
      await Promise.all(
        [LIMITS_KEY, DASHBOARD_KEY].map((queryKey) =>
          queryClient.refetchQueries({ queryKey }),
        ),
      )
    } finally {
      setRefreshing(false)
    }
  }

  function actions(l: CategoryLimit) {
    const c = l.category
    const edit = (label: string) => (
      <ActionButton
        label={label}
        accessibilityLabel={`${label} ${c}`}
        onPress={() => setEditing(l)}
      />
    )
    if (l.status === 'NEW' && l.proposedCents !== null) {
      const proposed = l.proposedCents
      return (
        <>
          <ActionButton
            label={`Aceitar ${formatBRL(proposed)}`}
            accessibilityLabel={`Aceitar ${c}`}
            disabled={busy}
            onPress={() => set(c, proposed)}
          />
          {edit('Ajustar')}
          <ActionButton
            label="Recusar"
            accessibilityLabel={`Recusar ${c}`}
            disabled={busy}
            onPress={() => clear(c)}
          />
        </>
      )
    }
    if (l.status === 'ACTIVE') {
      const current = l.limitCents
      const proposed = l.proposedCents
      return (
        <>
          {edit('Ajustar')}
          <ActionButton
            label="Remover"
            accessibilityLabel={`Remover ${c}`}
            tone="destructive"
            disabled={busy}
            onPress={() => clear(c)}
          />
          {proposed !== null && current !== null ? (
            <>
              <Text className="font-label text-sm text-foreground">
                {`Sugestão: ${formatBRL(proposed)}`}
              </Text>
              <ActionButton
                label="Usar"
                accessibilityLabel={`Usar ${c}`}
                disabled={busy}
                onPress={() => set(c, proposed)}
              />
              <ActionButton
                label="Manter"
                accessibilityLabel={`Manter ${c}`}
                disabled={busy}
                onPress={() => set(c, current)}
              />
            </>
          ) : null}
        </>
      )
    }
    return (
      <>
        <Text className="font-label text-sm text-muted-foreground">
          {l.status === 'DECLINED' ? 'Sem limite' : 'Sem histórico'}
        </Text>
        {edit('Definir')}
      </>
    )
  }

  const data = limits.data
  const active = data?.limits.filter((l) => l.status === 'ACTIVE') ?? []
  const suggestions = data?.limits.filter((l) => l.status !== 'ACTIVE') ?? []

  return (
    <ScrollView
      testID="planning-scroll"
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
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
          Planejamento
        </Text>
      </View>

      {limits.isPending ? <ActivityIndicator /> : null}
      {limits.isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar os tetos.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void limits.refetch()}
          />
        </View>
      ) : null}

      {data ? (
        <>
          <SummaryCard data={data} />
          <ReserveCard reserve={data.reserve} />

          {dashboard.data ? (
            <View className="gap-3">
              <DueTimeline dashboard={dashboard.data} />
              <View className="flex-row items-center justify-between rounded-xl border border-border bg-card p-4">
                <View className="gap-0.5">
                  <Text className="font-label text-xs text-muted-foreground">
                    Quanto posso gastar
                  </Text>
                  <Text
                    className={`font-label-strong text-lg ${dashboard.data.availableCents < 0 ? 'text-destructive' : 'text-foreground'}`}
                  >
                    {formatBRL(dashboard.data.availableCents)}
                  </Text>
                </View>
                <ActionButton
                  label="Ver dívidas"
                  onPress={() => router.push('/holdings')}
                />
              </View>
            </View>
          ) : null}
          {dashboard.isError ? (
            <View className="gap-2">
              <Text
                accessibilityRole="alert"
                className="font-label text-sm text-foreground"
              >
                Não foi possível carregar o cronograma.
              </Text>
              <ActionButton
                label="Tentar novamente"
                onPress={() => void dashboard.refetch()}
              />
            </View>
          ) : null}

          <View className="gap-3">
            <SectionHeader>Tetos por categoria</SectionHeader>
            {active.length === 0 ? (
              <Text className="font-label text-sm text-muted-foreground">
                Nenhum teto ativo. Aceite uma sugestão abaixo.
              </Text>
            ) : (
              [...active]
                .sort((a, b) => b.spentCents - a.spentCents)
                .map((l) => (
                  <LimitCard
                    key={l.category}
                    limit={l}
                    daysElapsed={data.daysElapsed}
                    daysInMonth={data.daysInMonth}
                  >
                    {actions(l)}
                  </LimitCard>
                ))
            )}
          </View>

          {suggestions.length > 0 ? (
            <View className="gap-3">
              <SectionHeader>Sugestões</SectionHeader>
              <Text className="font-label text-sm text-muted-foreground">
                Teto proposto pela mediana dos últimos 6 meses.
              </Text>
              {[...suggestions]
                .sort((a, b) => b.spentCents - a.spentCents)
                .map((l) => (
                  <LimitCard
                    key={l.category}
                    limit={l}
                    daysElapsed={data.daysElapsed}
                    daysInMonth={data.daysInMonth}
                  >
                    {actions(l)}
                  </LimitCard>
                ))}
            </View>
          ) : null}
        </>
      ) : null}

      {editing ? (
        <LimitEditSheet
          limit={editing}
          saving={busy}
          onSave={(cents) =>
            set(editing.category, cents, () => setEditing(null))
          }
          onClose={() => setEditing(null)}
        />
      ) : null}
    </ScrollView>
  )
}
