import { formatDate, transactionActions } from '@myfinances/core'
import {
  deleteTransaction,
  setTransactionTransfer,
  type Transaction,
} from '@myfinances/core/http/transactions'
import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { BottomSheet } from '@/components/bottom-sheet'
import { FormError } from '@/components/form-error'
import { useHideValues } from '@/components/hide-values'
import { SubmitButton } from '@/components/submit-button'
import {
  TRANSACTION_SHEET_MUTATION,
  TransactionEditForm,
} from './transaction-edit-form'

interface TransactionSheetProps {
  transaction: Transaction | null
  onClose: () => void
}

export function TransactionSheet({
  transaction,
  onClose,
}: TransactionSheetProps) {
  return (
    <BottomSheet
      visible={transaction !== null}
      title="Transação"
      onClose={onClose}
    >
      {transaction ? (
        <DetailContent
          key={transaction.id}
          transaction={transaction}
          onClose={onClose}
        />
      ) : null}
    </BottomSheet>
  )
}

function DetailContent({
  transaction,
  onClose,
}: {
  transaction: Transaction
  onClose: () => void
}) {
  const { money } = useHideValues()
  const queryClient = useQueryClient()
  const actions = transactionActions(transaction)
  // One action at a time: the form's save counts too.
  const busy = useIsMutating({ mutationKey: TRANSACTION_SHEET_MUTATION }) > 0
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  function invalidate(...keys: string[]) {
    return Promise.all(
      [...keys, 'transaction-review'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    )
  }

  const toggleTransfer = useMutation({
    mutationKey: TRANSACTION_SHEET_MUTATION,
    mutationFn: () =>
      setTransactionTransfer(transaction.id, !transaction.isTransfer),
    onSuccess: onClose,
    onSettled: () => invalidate('transactions', 'dashboard', 'analysis'),
    onError: (error) => console.warn('Failed to change the transfer', error),
  })
  const remove = useMutation({
    mutationKey: TRANSACTION_SHEET_MUTATION,
    mutationFn: () => deleteTransaction(transaction.id),
    onSuccess: onClose,
    onSettled: () =>
      invalidate('transactions', 'dashboard', 'accounts', 'analysis'),
    onError: (error) => console.warn('Failed to delete the entry', error),
  })

  const extraActions =
    actions.transfer || actions.remove ? (
      <View className="gap-2 border-t border-border pt-4">
        {actions.transfer ? (
          <SubmitButton
            label={
              transaction.isTransfer
                ? 'Desfazer transferência'
                : 'Marcar como transferência'
            }
            loading={toggleTransfer.isPending}
            disabled={busy}
            onPress={() => toggleTransfer.mutate()}
          />
        ) : null}
        {toggleTransfer.isError ? (
          <FormError message="Não foi possível alterar a transferência. Tente novamente." />
        ) : null}
        {actions.remove ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Apagar lançamento"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => setConfirmingDelete(true)}
            className="min-h-12 items-center justify-center rounded-lg border border-destructive px-4 disabled:opacity-60"
          >
            <Text className="font-label-strong text-base text-destructive">
              Apagar lançamento
            </Text>
          </Pressable>
        ) : null}
      </View>
    ) : null

  return (
    <>
      <Text className="font-label text-sm text-muted-foreground">
        {`${formatDate(transaction.date)} · ${transaction.account.name} · ${money(transaction.amountCents)}`}
      </Text>
      <TransactionEditForm
        transaction={transaction}
        onClose={onClose}
        show={{
          category: actions.category,
          recurrence: actions.recurrence,
          necessity: actions.necessity,
        }}
        extraActions={extraActions}
        requireDescription={actions.remove}
        disabled={busy}
      />
      {confirmingDelete ? (
        <View
          accessibilityRole="alert"
          className="gap-3 rounded-lg border border-destructive p-3"
        >
          <Text className="font-label-strong text-base text-foreground">
            Apagar este lançamento?
          </Text>
          <Text className="font-label text-sm text-muted-foreground">
            {`"${transaction.description}" será removido. Esta ação não pode ser desfeita.`}
          </Text>
          {remove.isError ? (
            <FormError message="Não foi possível apagar o lançamento. Tente novamente." />
          ) : null}
          <SubmitButton
            label="Apagar"
            loading={remove.isPending}
            disabled={busy}
            onPress={() => remove.mutate()}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancelar apagar"
            onPress={() => setConfirmingDelete(false)}
            className="min-h-11 items-center justify-center"
          >
            <Text className="font-label-strong text-base text-muted-foreground">
              Cancelar
            </Text>
          </Pressable>
        </View>
      ) : null}
    </>
  )
}
