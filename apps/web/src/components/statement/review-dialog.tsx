import { formatDate, transactionReviewQuery } from '@myfinances/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { useHideValues } from '@/components/hide-values'
import { NativeSelect } from '@/components/native-select'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { dismissRecurrence, type Recurrence } from '@/http/recurrences'
import { confirmRecurrence } from '@/http/review'
import {
  listCategories,
  setTransactionCategory,
  setTransactionTransfer,
  type Transaction,
} from '@/http/transactions'

import { transferRoute } from './transaction-display'

interface ReviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ReviewDialog({ open, onOpenChange }: ReviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <ReviewContent onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function ReviewContent({ onClose }: { onClose: () => void }) {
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
    onError: () =>
      toast.error('Não foi possível concluir a revisão. Tente novamente.'),
  })

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Para revisar</DialogTitle>
        <DialogDescription>
          {current ? GROUP_HINT[current.kind] : 'Fila de revisão do extrato.'}
        </DialogDescription>
      </DialogHeader>
      {review.isPending && <p className="text-sm">Carregando…</p>}
      {review.isError && (
        <p role="alert" className="text-sm">
          Não foi possível carregar a fila de revisão.
        </p>
      )}
      {review.data && !current && (
        <p className="text-sm">Nada mais para revisar.</p>
      )}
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
          pending={act.isPending}
          onSave={(category) =>
            act.mutate({
              id: current.item.id,
              run: () =>
                setTransactionCategory(current.item.id, category, false),
            })
          }
        />
      )}
      <DialogFooter>
        {current && (
          <Button
            type="button"
            variant="ghost"
            disabled={act.isPending}
            onClick={() => next(current.item.id)}
          >
            Revisar depois
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

const GROUP_HINT = {
  recurrence: 'Recorrente sugerido: confirme ou descarte.',
  transfer: 'Possível transferência entre suas contas.',
  uncategorized: 'Lançamento sem categoria.',
} as const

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
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{item.description}</span>
        <span className="text-muted-foreground text-xs">
          {money(item.expectedAmountCents)}
        </span>
      </div>
      <div className="flex gap-2">
        <Button type="button" disabled={pending} onClick={onConfirm}>
          Confirmar
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onDismiss}
        >
          Descartar
        </Button>
      </div>
    </div>
  )
}

function TransactionSummary({ item }: { item: Transaction }) {
  const { money } = useHideValues()
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sm font-medium">{item.description}</span>
      <span className="text-muted-foreground text-xs">
        {`${formatDate(item.date)} · ${item.account.name} · ${money(item.amountCents)}`}
      </span>
    </div>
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
    <div className="flex flex-col gap-3">
      <TransactionSummary item={item} />
      {item.transferAccount && (
        <p className="text-muted-foreground text-xs">{transferRoute(item)}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pending} onClick={() => onAnswer(true)}>
          Está certo
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onAnswer(false)}
        >
          Não é transferência
        </Button>
      </div>
    </div>
  )
}

function UncategorizedItem({
  item,
  pending,
  onSave,
}: {
  item: Transaction
  pending: boolean
  onSave: (category: string) => void
}) {
  const [category, setCategory] = useState('')
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
  })
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (category) onSave(category)
      }}
    >
      <TransactionSummary item={item} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="review-category">Categoria</Label>
        <NativeSelect
          id="review-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="" disabled>
            Sem categoria
          </option>
          {(categories.data ?? []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </NativeSelect>
      </div>
      <Button type="submit" disabled={pending || !category}>
        Salvar
      </Button>
    </form>
  )
}
