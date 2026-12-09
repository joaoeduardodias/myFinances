import { formatBRL, formatDate } from '@myfinances/core'
import { TransactionEditForm } from '@/components/transaction-edit-form'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { AnalysisExpense } from '@/http/analysis'

interface Props {
  transaction: AnalysisExpense | null
  onClose: () => void
}

export function TransactionDialog({ transaction, onClose }: Props) {
  return (
    <Dialog
      open={transaction !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      {transaction && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transação</DialogTitle>
            <DialogDescription>
              {formatDate(transaction.date)} · {transaction.accountName} ·{' '}
              {formatBRL(transaction.amountCents)}
            </DialogDescription>
          </DialogHeader>
          <TransactionEditForm
            key={transaction.id}
            transaction={transaction}
            onClose={onClose}
          />
        </DialogContent>
      )}
    </Dialog>
  )
}
