import {
  formatBRL,
  formatDate,
  formatShortMonth,
  GOAL_CATEGORY_LABELS,
  GOAL_PACE_LABELS,
  getApiErrorMessage,
  goalPace,
  goalProgressPercent,
  SOURCES_MISSING_TEXT,
  todayInSaoPaulo,
} from '@myfinances/core'
import {
  deleteContribution,
  deleteGoal,
  type GoalContribution,
  type GoalUpdate,
  getGoal,
  type SavingsGoal,
  updateGoal,
} from '@myfinances/core/http/goals'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'

import { ContributionSheet } from './contribution-sheet'
import { GoalForm } from './goal-form'
import { GoalHistoryChart } from './goal-history-chart'
import { GoalScenarios } from './goal-scenarios'
import {
  BackLink,
  GoalIcon,
  invalidateGoals,
  ProgressBar,
  percentText,
  useGoalsList,
} from './goal-ui'

const KIND_LABELS = { DEPOSIT: 'Aporte', WITHDRAWAL: 'Resgate' } as const

function statusLabel(goal: SavingsGoal, currentMonth: string) {
  if (goal.status === 'PAUSED') return 'Pausada'
  if (goal.status === 'ARCHIVED') return 'Arquivada'
  if (goal.status === 'COMPLETED') {
    return goal.completedAt
      ? `Concluída em ${formatShortMonth(goal.completedAt.slice(0, 7))}`
      : 'Concluída'
  }
  return GOAL_PACE_LABELS[goalPace(goal, currentMonth)]
}

function SavedHeader({
  goal,
  currentMonth,
}: {
  goal: SavingsGoal
  currentMonth: string
}) {
  const percent = goalProgressPercent(goal)
  const missing = Math.max(0, goal.targetCents - goal.savedCents)
  const plan = [
    `${formatBRL(goal.monthlyCents)}/mês`,
    goal.deadlineMonth
      ? `prazo ${formatShortMonth(goal.deadlineMonth)}`
      : 'sem prazo',
    goal.annualRate
      ? `rende ${percentText(goal.annualRate * 100)} ao ano`
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <View
      accessibilityLabel="Guardado"
      className="gap-3 rounded-xl border border-border bg-card p-5"
    >
      <View className="flex-row flex-wrap items-baseline gap-x-2">
        <Text className="font-display text-3xl text-foreground">
          {formatBRL(goal.savedCents)}
        </Text>
        <Text className="font-label text-base text-muted-foreground">{`de ${formatBRL(goal.targetCents)}`}</Text>
      </View>
      <ProgressBar value={percent} label={`Progresso de ${goal.name}`} />
      <View className="flex-row flex-wrap justify-between gap-2">
        <Text className="font-label text-sm text-muted-foreground">
          {percentText(percent)}
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          {missing > 0
            ? `Faltam ${formatBRL(missing)}`
            : 'Valor-alvo alcançado'}
        </Text>
        <Text className="font-label-strong text-sm text-foreground">
          {statusLabel(goal, currentMonth)}
        </Text>
      </View>
      {goal.mode === 'LINKED' && goal.investedCents !== null ? (
        <View className="gap-1">
          <Text className="font-label text-sm text-muted-foreground">{`Aportes próprios ${formatBRL(goal.investedCents)}`}</Text>
          <Text className="font-label text-sm text-muted-foreground">
            {`Rendimentos ${formatBRL(goal.savedCents - goal.investedCents)}`}
          </Text>
        </View>
      ) : null}
      <Text className="font-label text-sm text-muted-foreground">{plan}</Text>
    </View>
  )
}

function ContributionList({
  goalId,
  contributions,
}: {
  goalId: string
  contributions: GoalContribution[]
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const remove = useMutation({
    mutationFn: (id: string) => deleteContribution(goalId, id),
    onMutate: () => setError(null),
    onSuccess: () => invalidateGoals(queryClient),
    onError: async (e) =>
      setError(await getApiErrorMessage(e, 'Não foi possível apagar.')),
  })
  const rows = [...contributions].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-5">
      <Text
        accessibilityRole="header"
        className="font-label-strong text-base text-foreground"
      >
        Aportes e resgates
      </Text>
      {rows.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhum aporte lançado ainda.
        </Text>
      ) : null}
      {rows.map((row) => {
        const label = `${KIND_LABELS[row.kind]} de ${formatBRL(row.amountCents)} em ${formatDate(row.date)}`
        return (
          <View
            key={row.id}
            testID="contribution-row"
            accessibilityLabel={label}
            className="flex-row items-center justify-between gap-2"
          >
            <View className="flex-1">
              <Text className="font-label-strong text-sm text-foreground">
                {`${KIND_LABELS[row.kind]} · ${formatBRL(row.amountCents)}`}
              </Text>
              <Text className="font-label text-xs text-muted-foreground">
                {[formatDate(row.date), row.note].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Apagar ${label}`}
              disabled={remove.isPending}
              onPress={() => remove.mutate(row.id)}
              className="min-h-11 justify-center px-2"
            >
              <Text className="font-label-strong text-sm text-destructive">
                Apagar
              </Text>
            </Pressable>
          </View>
        )
      })}
      <FormError message={error} />
    </View>
  )
}

export function GoalDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const remove = useMutation({
    mutationFn: () => deleteGoal(id),
    onMutate: () => setError(null),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ['goals', id], exact: true })
      await queryClient.invalidateQueries({ queryKey: ['goals'] })
      router.replace('/goals')
    },
    onError: async (e) =>
      setError(await getApiErrorMessage(e, 'Não foi possível excluir a meta.')),
  })
  // While deleting and after it, the detail must not load again: it would answer 404
  // and flash the error before leaving the screen.
  const deleting = remove.isPending || remove.isSuccess
  const detail = useQuery({
    queryKey: ['goals', id],
    queryFn: () => getGoal(id),
    enabled: !deleting,
  })
  const list = useGoalsList()
  const currentMonth = todayInSaoPaulo().slice(0, 7)
  const freeSurplusCents = list.data?.freeSurplusCents ?? null

  const update = useMutation({
    mutationFn: (input: GoalUpdate) => updateGoal(id, input),
    onMutate: () => setError(null),
    onSuccess: () => invalidateGoals(queryClient),
    onError: async (e) =>
      setError(
        await getApiErrorMessage(e, 'Não foi possível atualizar a meta.'),
      ),
  })

  if (detail.isPending) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator />
      </View>
    )
  }
  if (detail.isError) {
    return (
      <View className="flex-1 justify-center gap-3 bg-background px-6">
        <Text
          accessibilityRole="alert"
          className="font-label text-sm text-foreground"
        >
          Não foi possível carregar a meta.
        </Text>
        <ActionButton
          label="Tentar novamente"
          onPress={() => void detail.refetch()}
        />
        <BackLink
          label="Voltar para as metas"
          onPress={() => router.replace('/goals')}
        />
      </View>
    )
  }

  const { goal } = detail.data
  const open = goal.status === 'ACTIVE' || goal.status === 'PAUSED'

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
    >
      <BackLink onPress={() => router.back()} />
      <View className="flex-row items-center gap-3">
        <GoalIcon category={goal.category} />
        <View className="flex-1">
          <Text className="font-label-strong text-xs uppercase tracking-wider text-primary">
            {GOAL_CATEGORY_LABELS[goal.category]}
          </Text>
          <Text
            accessibilityRole="header"
            className="font-display text-2xl text-foreground"
          >
            {goal.name}
          </Text>
        </View>
      </View>

      {goal.mode === 'LINKED' && goal.sourcesMissing ? (
        <Text
          accessibilityRole="alert"
          className="rounded-lg bg-destructive/10 px-3 py-2 font-label text-sm text-destructive"
        >
          {SOURCES_MISSING_TEXT}
        </Text>
      ) : null}

      <SavedHeader goal={goal} currentMonth={currentMonth} />
      {open ? (
        <SubmitButton label="Aporte extra" onPress={() => setSheetOpen(true)} />
      ) : null}
      {goal.status === 'ACTIVE' ? (
        <GoalScenarios
          goal={goal}
          currentMonth={currentMonth}
          freeSurplusCents={freeSurplusCents}
        />
      ) : null}
      <GoalHistoryChart detail={detail.data} currentMonth={currentMonth} />
      {goal.mode === 'MANUAL' ? (
        <ContributionList
          goalId={goal.id}
          contributions={detail.data.contributions}
        />
      ) : null}

      {editing ? (
        <View className="gap-3 rounded-xl border border-border bg-card p-5">
          <Text
            accessibilityRole="header"
            className="font-label-strong text-base text-foreground"
          >
            Editar meta
          </Text>
          <GoalForm
            goal={goal}
            submitLabel="Salvar"
            onSubmit={async (input) => {
              await updateGoal(goal.id, input)
              await invalidateGoals(queryClient)
              setEditing(false)
            }}
          />
        </View>
      ) : null}

      <FormError message={error} />
      {confirmDelete ? (
        <View className="gap-3 rounded-lg border border-border p-3">
          <Text className="font-label text-sm text-foreground">
            {`Excluir a meta ${goal.name}? Os aportes lançados nela são apagados. O dinheiro nas contas e investimentos não muda.`}
          </Text>
          <SubmitButton
            label="Excluir meta"
            loading={remove.isPending}
            onPress={() => remove.mutate()}
          />
          <ActionButton
            label="Cancelar"
            onPress={() => setConfirmDelete(false)}
          />
        </View>
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {open ? (
            <ActionButton
              label={editing ? 'Cancelar edição' : 'Editar'}
              onPress={() => setEditing((v) => !v)}
            />
          ) : null}
          {goal.status === 'ACTIVE' ? (
            <ActionButton
              label="Pausar"
              disabled={update.isPending}
              onPress={() => update.mutate({ status: 'PAUSED' })}
            />
          ) : null}
          {goal.status === 'PAUSED' || goal.status === 'ARCHIVED' ? (
            <ActionButton
              label="Retomar"
              disabled={update.isPending}
              onPress={() => update.mutate({ status: 'ACTIVE' })}
            />
          ) : null}
          {goal.status !== 'ARCHIVED' ? (
            <ActionButton
              label="Arquivar"
              disabled={update.isPending}
              onPress={() => update.mutate({ status: 'ARCHIVED' })}
            />
          ) : null}
          <ActionButton
            label="Excluir"
            tone="destructive"
            onPress={() => setConfirmDelete(true)}
          />
        </View>
      )}

      <ContributionSheet
        goal={goal}
        freeSurplusCents={freeSurplusCents}
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
      />
    </ScrollView>
  )
}
