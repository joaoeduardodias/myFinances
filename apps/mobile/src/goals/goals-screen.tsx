import {
  formatBRL,
  getApiErrorMessage,
  goalPace,
  goalProgressPercent,
  goalTerm,
  pickOptimization,
  todayInSaoPaulo,
} from '@myfinances/core'
import { type SavingsGoal, updateGoal } from '@myfinances/core/http/goals'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'
import { ChoiceChips } from '@/components/choice-chips'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'

import { GoalCard } from './goal-card'
import {
  invalidateGoals,
  ProgressBar,
  percentText,
  useGoalsList,
} from './goal-ui'

const FILTERS = [
  { value: 'all', label: 'Todas' },
  { value: 'SHORT', label: 'Curto prazo' },
  { value: 'MEDIUM', label: 'Médio prazo' },
  { value: 'LONG', label: 'Longo prazo' },
  { value: 'COMPLETED', label: 'Concluídas' },
  { value: 'ARCHIVED', label: 'Arquivadas' },
] as const

type FilterKey = (typeof FILTERS)[number]['value']

const inProgress = (goal: SavingsGoal) =>
  goal.status === 'ACTIVE' || goal.status === 'PAUSED'

function matches(
  goal: SavingsGoal,
  filter: FilterKey,
  currentMonth: string,
): boolean {
  if (filter === 'COMPLETED' || filter === 'ARCHIVED')
    return goal.status === filter
  if (!inProgress(goal)) return false
  return filter === 'all' || goalTerm(goal, currentMonth) === filter
}

function GoalsSummary({
  goals,
  currentMonth,
}: {
  goals: SavingsGoal[]
  currentMonth: string
}) {
  const saved = goals.reduce((sum, g) => sum + g.savedCents, 0)
  const target = goals.reduce((sum, g) => sum + g.targetCents, 0)
  const active = goals.filter((g) => g.status === 'ACTIVE')
  const monthly = active.reduce((sum, g) => sum + g.monthlyCents, 0)
  const paces = active.map((g) => goalPace(g, currentMonth))
  const onTrack = paces.filter((p) => p === 'ON_TRACK').length
  const behind = paces.filter((p) => p === 'BEHIND').length
  const percent = goalProgressPercent({
    savedCents: saved,
    targetCents: target,
  })

  return (
    <View
      accessibilityLabel="Resumo das metas"
      className="gap-3 rounded-xl border border-border bg-card p-5"
    >
      <Text className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground">
        Total guardado em metas
      </Text>
      <View className="flex-row flex-wrap items-baseline gap-x-2">
        <Text className="font-display text-3xl text-foreground">
          {formatBRL(saved)}
        </Text>
        <Text className="font-label text-base text-muted-foreground">{`de ${formatBRL(target)}`}</Text>
      </View>
      <ProgressBar value={percent} label="Progresso geral das metas" />
      <Text className="font-label text-sm text-muted-foreground">{`${percentText(percent)} do alvo`}</Text>
      <View className="flex-row flex-wrap gap-x-1">
        <Text className="font-label text-sm text-muted-foreground">
          Aporte planejado
        </Text>
        <Text className="font-label-strong text-sm text-foreground">{`${formatBRL(monthly)}/mês`}</Text>
      </View>
      <Text className="font-label text-sm text-muted-foreground">
        {`${onTrack} no ritmo · ${behind} ${behind === 1 ? 'precisa' : 'precisam'} de ajuste`}
      </Text>
    </View>
  )
}

function OptimizationCard({
  goals,
  currentMonth,
  freeSurplusCents,
}: {
  goals: SavingsGoal[]
  currentMonth: string
  freeSurplusCents: number | null
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const suggestion = pickOptimization(goals, currentMonth, freeSurplusCents)
  const goal = goals.find((g) => g.id === suggestion?.goalId)
  const apply = useMutation({
    mutationFn: (input: { id: string; monthlyCents: number }) =>
      updateGoal(input.id, { monthlyCents: input.monthlyCents }),
    onMutate: () => setError(null),
    onSuccess: () => invalidateGoals(queryClient),
    onError: async (e) =>
      setError(
        await getApiErrorMessage(e, 'Não foi possível atualizar o aporte.'),
      ),
  })
  if (!suggestion || !goal) return null

  return (
    <View
      accessibilityLabel="Sugestão de aporte"
      className="gap-3 rounded-xl border border-primary/40 bg-card p-5"
    >
      <Text className="font-label-strong text-base text-foreground">
        Otimização de aporte
      </Text>
      <Text className="font-label text-sm text-foreground">
        {`Some ${formatBRL(suggestion.extraCents)} por mês em ${goal.name} para chegar no prazo.`}
      </Text>
      <FormError message={error} />
      <SubmitButton
        label="Aplicar"
        loading={apply.isPending}
        onPress={() =>
          apply.mutate({
            id: goal.id,
            monthlyCents: goal.monthlyCents + suggestion.extraCents,
          })
        }
      />
    </View>
  )
}

export function GoalsScreen() {
  const { data, isPending, isError, refetch } = useGoalsList()
  const [filter, setFilter] = useState<FilterKey>('all')
  const [refreshing, setRefreshing] = useState(false)
  const currentMonth = todayInSaoPaulo().slice(0, 7)
  const goals = data?.goals ?? []
  const visible = goals.filter((g) => matches(g, filter, currentMonth))

  async function refresh() {
    setRefreshing(true)
    try {
      await refetch()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <View className="gap-1">
        <Text
          accessibilityRole="header"
          className="font-display text-2xl text-foreground"
        >
          Metas e sonhos
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Quanto falta, quando chega e quanto guardar por mês.
        </Text>
      </View>
      <SubmitButton
        label="Nova meta"
        onPress={() => router.push('/goal-new')}
      />

      {isPending ? <ActivityIndicator /> : null}
      {isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar as metas.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}
      {data && goals.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhuma meta ainda. Crie a primeira.
        </Text>
      ) : null}
      {data && goals.length > 0 ? (
        <>
          <GoalsSummary
            goals={goals.filter(inProgress)}
            currentMonth={currentMonth}
          />
          <OptimizationCard
            goals={goals}
            currentMonth={currentMonth}
            freeSurplusCents={data.freeSurplusCents}
          />
          <ChoiceChips
            label="Filtrar metas"
            options={[...FILTERS]}
            value={filter}
            onChange={setFilter}
          />
          {visible.length === 0 ? (
            <Text className="font-label text-sm text-muted-foreground">
              Nenhuma meta neste filtro.
            </Text>
          ) : (
            visible.map((goal) => (
              <GoalCard key={goal.id} goal={goal} currentMonth={currentMonth} />
            ))
          )}
        </>
      ) : null}
    </ScrollView>
  )
}
