import {
  formatBRL,
  getApiErrorMessage,
  groupDetail,
  groupItems,
  RECURRENCE_GROUPS,
  type RecurrenceTab,
  recurrencesInTab,
  recurringSummary,
  sortByNextDate,
  sumExpectedCents,
  tabCounts,
} from '@myfinances/core'
import {
  dismissRecurrence,
  listRecurrences,
  type Recurrence,
  updateRecurrence,
} from '@myfinances/core/http/recurrences'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
// The detail and form routes arrive with the next tasks; the cast goes away once
// expo-router's typed routes know them.
import { type Href, router } from 'expo-router'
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
import { ChoiceChips } from '@/components/choice-chips'
import { TextField } from '@/components/text-field'

import {
  Amount,
  RecurrenceItem,
  recurrenceSubtitle,
  StatusChip,
} from './recurrence-item'

const MONTH_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
})

const INVALIDATED_KEYS = ['recurrences', 'recurrence', 'dashboard']

function useRecurrenceAction(
  run: (id: string) => Promise<unknown>,
  failure: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => run(id),
    onSuccess: () =>
      Promise.all(
        INVALIDATED_KEYS.map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
    onError: async (error) =>
      Alert.alert('Recorrentes', await getApiErrorMessage(error, failure)),
  })
}

function Kpi({
  label,
  value,
  hint,
  percent,
}: {
  label: string
  value: string
  hint?: string
  percent?: number
}) {
  return (
    <View className="min-w-[45%] flex-1 gap-0.5 rounded-lg border border-border bg-card px-4 py-3">
      <Text className="font-label text-xs text-muted-foreground">{label}</Text>
      <Text className="font-display text-lg text-foreground">{value}</Text>
      {hint ? (
        <Text className="font-label text-xs text-muted-foreground">{hint}</Text>
      ) : null}
      {percent === undefined ? null : (
        <View className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
          <View className="h-full bg-income" style={{ width: `${percent}%` }} />
        </View>
      )}
    </View>
  )
}

function Summary({ recurrences }: { recurrences: Recurrence[] }) {
  const summary = recurringSummary(recurrences)
  return (
    <View className="flex-row flex-wrap gap-3">
      <Kpi
        label="Sai por mês"
        value={formatBRL(summary.outCents)}
        hint="contas e empréstimos"
      />
      <Kpi
        label="Entra por mês"
        value={formatBRL(summary.incomingCents)}
        hint={
          summary.externalIncomingCents
            ? `${formatBRL(summary.externalIncomingCents)} fora da Pluggy`
            : 'recebimentos'
        }
      />
      <Kpi
        label="Pago este mês"
        value={`${summary.paidCount} de ${summary.trackedCount}`}
        percent={summary.paidPercent}
      />
      <Kpi
        label="Empréstimos"
        value={formatBRL(summary.loansLeftCents)}
        hint="ainda a pagar"
      />
    </View>
  )
}

function Suggestions({ suggestions }: { suggestions: Recurrence[] }) {
  const confirm = useRecurrenceAction(
    (id) => updateRecurrence(id, { status: 'CONFIRMED' }),
    'Não foi possível confirmar. Tente novamente.',
  )
  const dismiss = useRecurrenceAction(
    (id) => dismissRecurrence(id),
    'Não foi possível descartar. Tente novamente.',
  )
  if (suggestions.length === 0) return null

  function askToDismiss(r: Recurrence) {
    Alert.alert(
      'Descartar sugestão?',
      `"${r.description}" não será sugerido de novo.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: () => dismiss.mutate(r.id),
        },
      ],
    )
  }

  const busy = confirm.isPending || dismiss.isPending
  return (
    <View className="gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3">
      <Text
        accessibilityRole="header"
        className="font-label-strong text-sm text-foreground"
      >
        {`${suggestions.length === 1 ? '1 sugestão' : `${suggestions.length} sugestões`}: achamos isto se repetindo. Confirme ou descarte.`}
      </Text>
      {suggestions.map((r) => (
        <View key={r.id} className="gap-2">
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1 gap-0.5">
              <Text className="font-label-strong text-base text-foreground">
                {r.description}
              </Text>
              <Text className="font-label text-xs text-muted-foreground">
                {recurrenceSubtitle(r)}
              </Text>
            </View>
            <Amount recurrence={r} />
          </View>
          <View className="flex-row gap-2">
            <ActionButton
              label="Confirmar"
              accessibilityLabel={`Confirmar ${r.description}`}
              disabled={busy}
              onPress={() => confirm.mutate(r.id)}
            />
            <ActionButton
              label="Descartar"
              accessibilityLabel={`Descartar ${r.description}`}
              disabled={busy}
              onPress={() => askToDismiss(r)}
            />
          </View>
        </View>
      ))}
    </View>
  )
}

function GroupSection({
  group,
  items,
}: {
  group: (typeof RECURRENCE_GROUPS)[number]
  items: Recurrence[]
}) {
  const summary = [
    `${formatBRL(sumExpectedCents(items))}/mês`,
    groupDetail(group, items),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <View className="gap-2">
      <View className="gap-0.5">
        <Text
          accessibilityRole="header"
          className="font-label-strong text-base text-foreground"
        >
          {group.title}
        </Text>
        <Text className="font-label text-xs text-muted-foreground">
          {summary}
        </Text>
      </View>
      <View className="overflow-hidden rounded-lg border border-border bg-card">
        {items.map((r, index) => (
          <View
            key={r.id}
            className={index > 0 ? 'border-t border-border' : ''}
          >
            <RecurrenceItem
              recurrence={r}
              onPress={() => router.push(`/recurrence/${r.id}` as Href)}
            />
          </View>
        ))}
      </View>
    </View>
  )
}

function ArchivedList({
  items,
  tab,
}: {
  items: Recurrence[]
  tab: Exclude<RecurrenceTab, 'ACTIVE'>
}) {
  const action = tab === 'DISMISSED' ? 'Reativar' : 'Reabrir'
  const reactivate = useRecurrenceAction(
    (id) => updateRecurrence(id, { status: 'CONFIRMED' }),
    `Não foi possível ${action.toLowerCase()}. Tente novamente.`,
  )
  if (items.length === 0) {
    return (
      <Text className="font-label text-sm text-muted-foreground">
        {tab === 'DISMISSED'
          ? 'Nenhum recorrente descartado.'
          : 'Nenhum empréstimo quitado.'}
      </Text>
    )
  }
  return (
    <View className="overflow-hidden rounded-lg border border-border bg-card">
      {items.map((r, index) => (
        <View
          key={r.id}
          className={`gap-2 px-4 py-3 ${index > 0 ? 'border-t border-border' : ''}`}
        >
          <View className="flex-row items-start justify-between gap-3">
            <View className="flex-1 gap-0.5">
              <Text className="font-label-strong text-base text-foreground">
                {r.description}
              </Text>
              <Text className="font-label text-xs text-muted-foreground">
                {recurrenceSubtitle(r)}
              </Text>
            </View>
            <Amount recurrence={r} />
          </View>
          <StatusChip recurrence={r} />
          {/* Paid off by the installment count reopens by editing the count, not by status. */}
          {tab === 'DISMISSED' || r.status === 'PAID_OFF' ? (
            <View className="flex-row">
              <ActionButton
                label={action}
                accessibilityLabel={`${action} ${r.description}`}
                disabled={reactivate.isPending}
                onPress={() => reactivate.mutate(r.id)}
              />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  )
}

export function RecurringScreen() {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<RecurrenceTab>('ACTIVE')
  const [search, setSearch] = useState('')
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['recurrences'],
    queryFn: listRecurrences,
  })

  async function refresh() {
    setRefreshing(true)
    try {
      await queryClient.refetchQueries({ queryKey: ['recurrences'] })
    } finally {
      setRefreshing(false)
    }
  }

  const counts = tabCounts(data ?? [])
  const active = sortByNextDate(recurrencesInTab(data ?? [], 'ACTIVE', search))
  const tabOptions: { value: RecurrenceTab; label: string }[] = [
    { value: 'ACTIVE', label: 'Ativos' },
    { value: 'PAID_OFF', label: `Quitados (${counts.PAID_OFF})` },
    { value: 'DISMISSED', label: `Descartados (${counts.DISMISSED})` },
  ]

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
          Recorrentes
        </Text>
        <Text className="font-label text-sm capitalize text-muted-foreground">
          {MONTH_FORMAT.format(new Date())}
        </Text>
      </View>

      <View className="flex-row">
        <ActionButton
          label="Novo recorrente"
          onPress={() => router.push('/recurrence-form' as Href)}
        />
      </View>

      {isPending ? <ActivityIndicator accessibilityLabel="Carregando" /> : null}
      {isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar os recorrentes.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}

      {data ? (
        <>
          <Summary recurrences={data} />
          <Suggestions
            suggestions={data.filter((r) => r.status === 'SUGGESTED')}
          />
          <ChoiceChips
            label="Situação"
            options={tabOptions}
            value={tab}
            onChange={setTab}
          />
          <TextField
            label="Buscar recorrente"
            placeholder="Buscar"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
          />
          {tab === 'ACTIVE' ? (
            active.length === 0 ? (
              <Text className="font-label text-sm text-muted-foreground">
                {search.trim()
                  ? 'Nenhum recorrente encontrado.'
                  : 'Nenhum recorrente ativo.'}
              </Text>
            ) : (
              RECURRENCE_GROUPS.map((group) => {
                const items = groupItems(group, active)
                return items.length === 0 ? null : (
                  <GroupSection key={group.id} group={group} items={items} />
                )
              })
            )
          ) : (
            <ArchivedList
              items={recurrencesInTab(data, tab, search)}
              tab={tab}
            />
          )}
        </>
      ) : null}
    </ScrollView>
  )
}
