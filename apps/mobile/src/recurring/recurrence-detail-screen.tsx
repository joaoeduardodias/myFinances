import {
  formatBRL,
  formatDate,
  getApiErrorMessage,
  linkedMessage,
  shortMonth,
} from '@myfinances/core'
import {
  deleteRecurrence,
  dismissLinkSuggestion,
  dismissRecurrence,
  getRecurrence,
  linkTransactions,
  type Recurrence,
  type RecurrenceTx,
  unlinkTransaction,
  updateRecurrence,
} from '@myfinances/core/http/recurrences'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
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

import { LinkTransactionsSheet } from './link-transactions-sheet'
import {
  Amount,
  LoanProgress,
  recurrenceSubtitle,
  StatusChip,
} from './recurrence-item'

const INVALIDATED_KEYS = ['recurrences', 'recurrence', 'dashboard']

function useRecurrenceMutation<T, R = unknown>(
  run: (arg: T) => Promise<R>,
  {
    failure,
    onDone,
    beforeInvalidate,
  }: {
    failure: string
    onDone?: (result: R) => void
    beforeInvalidate?: () => void
  },
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (arg: T) => run(arg),
    onSuccess: async (result) => {
      beforeInvalidate?.()
      await Promise.all(
        INVALIDATED_KEYS.map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      )
      onDone?.(result)
    },
    onError: async (error) =>
      Alert.alert('Recorrentes', await getApiErrorMessage(error, failure)),
  })
}

function txLabel(tx: RecurrenceTx) {
  return `${formatDate(tx.date)} · ${tx.description}`
}

function MonthBars({
  months,
}: {
  months: { month: string; amountCents: number }[]
}) {
  const max = Math.max(1, ...months.map((m) => m.amountCents))
  const label = `Últimos 6 meses: ${months
    .map((m) => `${shortMonth(m.month)} ${formatBRL(m.amountCents)}`)
    .join(', ')}`
  return (
    <View className="gap-1">
      <Text className="font-label text-xs text-muted-foreground">
        Últimos 6 meses
      </Text>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        className="h-20 flex-row items-end gap-2"
      >
        {months.map((m, index) => (
          <View key={m.month} className="flex-1 items-center gap-1">
            <View
              className={`w-full rounded-t-sm ${index === months.length - 1 ? 'bg-amber-500/70' : 'bg-muted-foreground/40'}`}
              style={{
                height: `${Math.max(6, (m.amountCents / max) * 100) * 0.6}%`,
              }}
            />
            <Text className="font-label text-[10px] text-muted-foreground">
              {shortMonth(m.month)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

function Suggestion({
  tx,
  busy,
  onLink,
  onRefuse,
}: {
  tx: RecurrenceTx
  busy: boolean
  onLink: () => void
  onRefuse: () => void
}) {
  return (
    <View className="gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
      <Text className="font-label text-sm text-foreground">
        {'Parece deste recorrente: '}
        <Text className="font-label-strong">{`${txLabel(tx)} · ${formatBRL(tx.amountCents)}`}</Text>
        <Text className="text-muted-foreground">{` (${tx.account.name})`}</Text>
      </Text>
      <View className="flex-row gap-2">
        <ActionButton label="Vincular" disabled={busy} onPress={onLink} />
        <ActionButton label="Não é" disabled={busy} onPress={onRefuse} />
      </View>
    </View>
  )
}

function confirmDelete(recurrence: Recurrence, onConfirm: () => void) {
  Alert.alert(
    'Apagar recorrente?',
    `"${recurrence.description}" será apagado. As transações continuam, só perdem o vínculo. Se a Pluggy continuar trazendo, ele pode voltar como sugestão; para não voltar, use Descartar.`,
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: onConfirm },
    ],
  )
}

export function RecurrenceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const [sheet, setSheet] = useState<'pick' | 'linked' | null>(null)
  const [deleted, setDeleted] = useState(false)
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['recurrence', id],
    queryFn: () => getRecurrence(id),
    enabled: !deleted,
  })

  const unlink = useRecurrenceMutation(
    (txId: string) => unlinkTransaction(id, txId),
    { failure: 'Não foi possível desvincular. Tente novamente.' },
  )
  const link = useRecurrenceMutation(
    (txId: string) => linkTransactions(id, [txId]),
    {
      // The similar ones come along: the message says how many.
      onDone: (result) => Alert.alert('Recorrentes', linkedMessage(result)),
      failure: 'Não foi possível vincular. Tente novamente.',
    },
  )
  const refuse = useRecurrenceMutation(
    (txId: string) => dismissLinkSuggestion(id, txId),
    { failure: 'Não foi possível registrar. Tente novamente.' },
  )
  const payOff = useRecurrenceMutation(
    () => updateRecurrence(id, { status: 'PAID_OFF' }),
    { failure: 'Não foi possível atualizar. Tente novamente.' },
  )
  const dismiss = useRecurrenceMutation(() => dismissRecurrence(id), {
    onDone: () => router.back(),
    failure: 'Não foi possível descartar. Tente novamente.',
  })
  const remove = useRecurrenceMutation(() => deleteRecurrence(id), {
    onDone: () => router.back(),
    failure: 'Não foi possível apagar. Tente novamente.',
    // The screen stays mounted until the back navigation ends: drop the deleted
    // recurrence before invalidating, or it is refetched (404) and flashes an error.
    beforeInvalidate: () => {
      setDeleted(true)
      queryClient.removeQueries({ queryKey: ['recurrence', id] })
    },
  })

  const busy =
    unlink.isPending || link.isPending || refuse.isPending || payOff.isPending

  async function refresh() {
    setRefreshing(true)
    try {
      await queryClient.refetchQueries({ queryKey: ['recurrence', id] })
    } finally {
      setRefreshing(false)
    }
  }

  const recurrence = data?.recurrence
  const isExternal = recurrence?.kind === 'EXTERNAL'

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        hitSlop={8}
        onPress={() => router.back()}
        className="min-h-11 justify-center self-start"
      >
        <Text className="font-label-strong text-sm text-primary">Voltar</Text>
      </Pressable>

      {isPending ? <ActivityIndicator accessibilityLabel="Carregando" /> : null}
      {isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar o detalhe.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}

      {data && recurrence ? (
        <>
          <View className="gap-1">
            <View className="flex-row items-start justify-between gap-3">
              <Text
                accessibilityRole="header"
                className="flex-1 font-display text-2xl text-foreground"
              >
                {recurrence.description}
              </Text>
              <Amount recurrence={recurrence} />
            </View>
            <Text className="font-label text-sm text-muted-foreground">
              {recurrenceSubtitle(recurrence)}
            </Text>
            <StatusChip recurrence={recurrence} />
            <LoanProgress recurrence={recurrence} />
          </View>

          {isExternal ? (
            <Text className="font-label text-sm text-muted-foreground">
              Lançado à mão: não passa pela Pluggy, conta como feito na data e
              fica fora do "Quanto posso gastar".
            </Text>
          ) : (
            <>
              <MonthBars months={data.months} />
              <View className="gap-1">
                <Text className="font-label text-xs text-muted-foreground">
                  {`Transações vinculadas (${data.linked.total})`}
                </Text>
                {data.linked.total === 0 ? (
                  <Text className="font-label text-sm text-muted-foreground">
                    Nenhuma ainda. Escolha as transações que são deste
                    recorrente.
                  </Text>
                ) : (
                  <View
                    accessibilityLabel="Transações vinculadas"
                    className="gap-1"
                  >
                    {data.linked.items.map((tx) => (
                      <View key={tx.id} className="flex-row items-center gap-2">
                        <Text
                          numberOfLines={2}
                          className="flex-1 font-label text-sm text-foreground"
                        >
                          {`${txLabel(tx)} · ${tx.account.name}`}
                        </Text>
                        <Text className="font-label text-sm text-foreground">
                          {formatBRL(tx.amountCents)}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Desvincular ${tx.description} de ${formatDate(tx.date)}`}
                          accessibilityState={{ disabled: busy }}
                          disabled={busy}
                          hitSlop={8}
                          onPress={() => unlink.mutate(tx.id)}
                          className="size-11 items-center justify-center disabled:opacity-60"
                        >
                          <Text className="font-label-strong text-base text-muted-foreground">
                            ✕
                          </Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}
                {data.linked.total > data.linked.items.length ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Ver todas (${data.linked.total})`}
                    onPress={() => setSheet('linked')}
                    className="min-h-11 justify-center self-start"
                  >
                    <Text className="font-label-strong text-sm text-primary">
                      {`Ver todas (${data.linked.total})`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {data.suggestions.map((tx) => (
                <Suggestion
                  key={tx.id}
                  tx={tx}
                  busy={busy}
                  onLink={() => link.mutate(tx.id)}
                  onRefuse={() => refuse.mutate(tx.id)}
                />
              ))}
            </>
          )}

          <View className="flex-row flex-wrap gap-2">
            {isExternal ? null : (
              <ActionButton
                label="Escolher transações"
                onPress={() => setSheet('pick')}
              />
            )}
            <ActionButton
              label="Editar"
              accessibilityLabel={`Editar ${recurrence.description}`}
              onPress={() =>
                router.push({
                  pathname: '/recurrence-form',
                  params: { id },
                })
              }
            />
            {recurrence.kind === 'LOAN' && !recurrence.paidOff ? (
              <ActionButton
                label="Marcar como quitado"
                disabled={payOff.isPending}
                onPress={() => payOff.mutate(undefined)}
              />
            ) : null}
            <ActionButton
              label="Descartar"
              disabled={dismiss.isPending}
              onPress={() => dismiss.mutate(undefined)}
            />
            <ActionButton
              label="Apagar"
              tone="destructive"
              disabled={remove.isPending}
              onPress={() =>
                confirmDelete(recurrence, () => remove.mutate(undefined))
              }
            />
          </View>

          <LinkTransactionsSheet
            recurrence={recurrence}
            onlyLinked={sheet === 'linked'}
            visible={sheet !== null}
            onClose={() => setSheet(null)}
          />
        </>
      ) : null}
    </ScrollView>
  )
}
