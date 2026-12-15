import { formatDate, transactionActions } from '@myfinances/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { useHideValues } from '@/components/hide-values'
import { TransactionEditForm } from '@/components/transaction-edit-form'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  deleteTransaction,
  setTransactionTransfer,
  type Transaction,
} from '@/http/transactions'

interface Props {
  transaction: Transaction | null
  onClose: () => void
}

export function TransactionDetailDialog({ transaction, onClose }: Props) {
  return (
    <Dialog
      open={transaction !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      {transaction && (
        <DetailContent
          key={transaction.id}
          transaction={transaction}
          onClose={onClose}
        />
      )}
    </Dialog>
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
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  function invalidate(...keys: string[]) {
    return Promise.all(
      [...keys, 'transaction-review'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    )
  }

  const toggleTransfer = useMutation({
    mutationFn: () =>
      setTransactionTransfer(transaction.id, !transaction.isTransfer),
    onSuccess: onClose,
    onSettled: () =>
      invalidate('transactions', 'dashboard', 'analysis', 'reports'),
    onError: () =>
      toast.error('Não foi possível alterar a transferência. Tente novamente.'),
  })
  const remove = useMutation({
    mutationFn: () => deleteTransaction(transaction.id),
    onSuccess: onClose,
    onSettled: () =>
      invalidate(
        'transactions',
        'dashboard',
        'accounts',
        'analysis',
        'reports',
      ),
    onError: () =>
      toast.error('Não foi possível apagar o lançamento. Tente novamente.'),
  })

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Transação</DialogTitle>
        <DialogDescription>
          {formatDate(transaction.date)} · {transaction.account.name} ·{' '}
          {money(transaction.amountCents)}
        </DialogDescription>
      </DialogHeader>
      <TransactionEditForm
        transaction={transaction}
        onClose={onClose}
        show={{
          category: actions.category,
          recurrence: actions.recurrence,
          necessity: actions.necessity,
        }}
        extraActions={
          actions.transfer || actions.remove ? (
            <div className="flex flex-wrap gap-2 border-t pt-4">
              {actions.transfer && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={toggleTransfer.isPending}
                  onClick={() => toggleTransfer.mutate()}
                >
                  {transaction.isTransfer
                    ? 'Desfazer transferência'
                    : 'Marcar como transferência'}
                </Button>
              )}
              {actions.remove && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setConfirmingDelete(true)}
                >
                  Apagar lançamento
                </Button>
              )}
            </div>
          ) : null
        }
      />
      <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar este lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {`"${transaction.description}" será removido. Esta ação não pode ser desfeita.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                // Keep the confirmation open (and disabled) until the request settles.
                e.preventDefault()
                remove.mutate()
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DialogContent>
  )
}
