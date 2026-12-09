import { formatDate, transactionReviewQuery } from '@myfinances/core'
import {
  dismissRecurrence,
  type Recurrence,
} from '@myfinances/core/http/recurrences'
import { confirmRecurrence } from '@myfinances/core/http/review'
import {
  setTransactionTransfer,
  type Transaction,
} from '@myfinances/core/http/transactions'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { BottomSheet } from '@/components/bottom-sheet'
import { FormError } from '@/components/form-error'
import { useHideValues } from '@/components/hide-values'
import { SubmitButton } from '@/components/submit-button'
import { transferRoute } from './statement-day-list'
import { TransactionEditForm } from './transaction-edit-form'

export function reviewTotal(review: {
  recurrences: { total: number }
  transfers: { total: number }
  uncategorized: { total: number }
}) {
  return (
    review.recurrences.total +
    review.transfers.total +
    review.uncategorized.total
  )
}

/** "Para revisar (N)" entry of the statement; hidden while the queue is empty. */
export function ReviewCard() {
  const [open, setOpen] = useState(false)
  const review = useQuery(transactionReviewQuery())
  const total = review.data ? reviewTotal(review.data) : 0

  return (
    <>
      {total > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Para revisar (${total})`}
          onPress={() => setOpen(true)}
          className="min-h-14 gap-0.5 rounded-lg border border-border bg-card p-4 active:opacity-80"
        >
          <Text className="font-label-strong text-sm text-foreground">
            {`Para revisar (${total})`}
          </Text>
          <Text className="font-label text-xs text-muted-foreground">
            Sugestões e lançamentos que precisam da sua conferência.
          </Text>
        </Pressable>
      )}
      <ReviewSheet visible={open} onClose={() => setOpen(false)} />
    </>
  )
}

interface ReviewSheetProps {
  visible: boolean
  onClose: () => void
}

export function ReviewSheet({ visible, onClose }: ReviewSheetProps) {
  return (
    <BottomSheet visible={visible} title="Para revisar" onClose={onClose}>
      {visible ? <ReviewContent /> : null}
    </BottomSheet>
  )
}

const GROUP_HINT = {
  recurrence: 'Recorrente sugerido: confirme ou descarte.',
  transfer: 'Possível transferência entre suas contas.',
  uncategorized: 'Lançamento sem categoria.',
} as const

function ReviewContent() {
  const queryClient = useQueryClient()
  const review = useQuery(transactionReviewQuery())
  // Handled or postponed items leave the queue at once, without waiting for the refetch.
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())

  const queue = review.data
    ? [
        ...review.data.recurrences.items.map((item) => ({
          kind: 'recurrence' as const,
          item,
        })),
        ...review.data.transfers.items.map((item) => ({
          kind: 'transfer' as const,
          item,
        })),
        ...review.data.uncategorized.items.map((item) => ({
          kind: 'uncategorized' as const,
          item,
        })),
      ]
    : []
  const current = queue.find((entry) => !done.has(entry.item.id))

  function next(id: string) {
    setDone((previous) => new Set(previous).add(id))
  }

  const act = useMutation({
    mutationFn: (v: { id: string; run: () => Promise<void> }) => v.run(),
    onSuccess: (_, v) => next(v.id),
    onSettled: () =>
      Promise.all(
        ['transaction-review', 'transactions', 'dashboard', 'recurrences'].map(
          (key) => queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
    onError: (error) => console.warn('Failed to act on the review item', error),
  })

  return (
    <>
      <Text className="font-label text-sm text-muted-foreground">
        {current ? GROUP_HINT[current.kind] : 'Fila de revisão do extrato.'}
      </Text>
      {review.isPending && (
        <Text className="font-label text-base text-foreground">
          Carregando…
        </Text>
      )}
      {review.isError && (
        <FormError message="Não foi possível carregar a fila de revisão." />
      )}
      {review.data && !current && (
        <Text className="font-label text-base text-foreground">
          Nada mais para revisar.
        </Text>
      )}
      {act.isError ? (
        <FormError message="Não foi possível concluir a revisão. Tente novamente." />
      ) : null}
      {current?.kind === 'recurrence' && (
        <RecurrenceItem
          key={current.item.id}
          item={current.item}
          pending={act.isPending}
          onConfirm={() =>
            act.mutate({
              id: current.item.id,
              run: () => confirmRecurrence(current.item.id),
            })
          }
          onDismiss={() =>
            act.mutate({
              id: current.item.id,
              run: () => dismissRecurrence(current.item.id),
            })
          }
        />
      )}
      {current?.kind === 'transfer' && (
        <TransferItem
          key={current.item.id}
          item={current.item}
          pending={act.isPending}
          onAnswer={(isTransfer) =>
            act.mutate({
              id: current.item.id,
              run: () => setTransactionTransfer(current.item.id, isTransfer),
            })
          }
        />
      )}
      {current?.kind === 'uncategorized' && (
        <UncategorizedItem
          key={current.item.id}
          item={current.item}
          onDone={() => next(current.item.id)}
        />
      )}
      {current ? (
        <OutlineButton
          label="Revisar depois"
          disabled={act.isPending}
          onPress={() => next(current.item.id)}
        />
      ) : null}
    </>
  )
}

function OutlineButton({
  label,
  disabled = false,
  onPress,
}: {
  label: string
  disabled?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-12 items-center justify-center rounded-lg border border-border px-4 disabled:opacity-60"
    >
      <Text className="font-label-strong text-base text-foreground">
        {label}
      </Text>
    </Pressable>
  )
}

function RecurrenceItem({
  item,
  pending,
  onConfirm,
  onDismiss,
}: {
  item: Recurrence
  pending: boolean
  onConfirm: () => void
  onDismiss: () => void
}) {
  const { money } = useHideValues()
  return (
    <View className="gap-3">
      <View className="gap-0.5">
        <Text className="font-label-strong text-base text-foreground">
          {item.description}
        </Text>
        <Text className="font-label text-xs text-muted-foreground">
          {money(item.expectedAmountCents)}
        </Text>
      </View>
      <SubmitButton label="Confirmar" loading={pending} onPress={onConfirm} />
      <OutlineButton label="Descartar" disabled={pending} onPress={onDismiss} />
    </View>
  )
}

function TransactionSummary({ item }: { item: Transaction }) {
  const { money } = useHideValues()
  return (
    <View className="gap-0.5">
      <Text className="font-label-strong text-base text-foreground">
        {item.description}
      </Text>
      <Text className="font-label text-xs text-muted-foreground">
        {`${formatDate(item.date)} · ${item.account.name} · ${money(item.amountCents)}`}
      </Text>
    </View>
  )
}

function TransferItem({
  item,
  pending,
  onAnswer,
}: {
  item: Transaction
  pending: boolean
  onAnswer: (isTransfer: boolean) => void
}) {
  return (
    <View className="gap-3">
      <TransactionSummary item={item} />
      {item.transferAccount ? (
        <Text className="font-label text-xs text-muted-foreground">
          {transferRoute(item)}
        </Text>
      ) : null}
      <SubmitButton
        label="Está certo"
        loading={pending}
        onPress={() => onAnswer(true)}
      />
      <OutlineButton
        label="Não é transferência"
        disabled={pending}
        onPress={() => onAnswer(false)}
      />
    </View>
  )
}

function UncategorizedItem({
  item,
  onDone,
}: {
  item: Transaction
  onDone: () => void
}) {
  // Same save flow as the detail sheet, so identical ones are asked about.
  return (
    <View className="gap-3">
      <TransactionSummary item={item} />
      <TransactionEditForm
        transaction={item}
        onClose={onDone}
        showCancel={false}
        show={{
          description: false,
          category: true,
          recurrence: false,
          necessity: false,
        }}
      />
    </View>
  )
}
