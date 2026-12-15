import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { NativeSelect } from '@/components/native-select'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  getTransactionSimilar,
  saveTransactionRecurrence,
  setTransactionDescription,
  setTransactionNecessity,
  type TransactionNecessity,
} from '@/http/analysis'
import { listCategories, setTransactionCategory } from '@/http/transactions'

export interface EditableTransaction {
  id: string
  description: string
  category: string | null
  necessity: TransactionNecessity | null
  amountCents: number
}

interface FieldVisibility {
  description?: boolean
  category: boolean
  recurrence: boolean
  necessity: boolean
}

interface Props {
  transaction: EditableTransaction
  onClose: () => void
  /** Which fields the form offers; the Análise dialog shows them all. */
  show?: FieldVisibility
  /** Extra actions, rendered above the Cancelar/Salvar footer. */
  extraActions?: ReactNode
  /** The review queue has its own "Revisar depois", so it hides Cancelar. */
  showCancel?: boolean
  /** Saving makes no sense until a category is chosen (the review queue). */
  requireCategory?: boolean
}

const ALL_FIELDS: FieldVisibility = {
  category: true,
  recurrence: true,
  necessity: true,
}

export function TransactionEditForm({
  transaction,
  onClose,
  show = ALL_FIELDS,
  extraActions,
  showCancel = true,
  requireCategory = false,
}: Props) {
  const queryClient = useQueryClient()
  const [description, setDescription] = useState(transaction.description)
  const [category, setCategory] = useState(transaction.category ?? '')
  const [necessity, setNecessity] = useState<TransactionNecessity | null>(
    transaction.necessity,
  )
  // Com iguais e algo que vale para elas, o Salvar pergunta antes.
  const [confirming, setConfirming] = useState(false)
  const [saveRecurrence, setSaveRecurrence] = useState(false)

  const similar = useQuery({
    queryKey: ['transaction-similar', transaction.id],
    queryFn: () => getTransactionSimilar(transaction.id),
  })
  const similarCount = similar.data?.similar ?? 0
  const isRecurrence = similar.data?.recurrenceStatus === 'CONFIRMED'
  const descriptionChanged =
    description.trim() !== transaction.description.trim()
  const categoryChanged =
    !!category && category !== (transaction.category ?? '')

  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
  })
  const categoryNames = categories.data ?? []

  const save = useMutation({
    mutationFn: async (applyToSimilar: boolean) => {
      if (descriptionChanged) {
        await setTransactionDescription(
          transaction.id,
          description.trim(),
          applyToSimilar,
        )
      }
      // Depois da descrição: o recorrente leva o nome novo.
      if (saveRecurrence && !isRecurrence) {
        await saveTransactionRecurrence(transaction.id)
      }
      if (categoryChanged) {
        await setTransactionCategory(transaction.id, category, applyToSimilar)
      }
      if (necessity !== transaction.necessity) {
        await setTransactionNecessity(transaction.id, necessity)
      }
    },
    onSuccess: onClose,
    onSettled: () =>
      Promise.all(
        [
          'analysis',
          'analysis-transactions',
          'reports',
          'transactions',
          'dashboard',
          'recurrences',
          'transaction-similar',
          'transaction-review',
        ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      ),
    onError: () => {
      setConfirming(false)
      toast.error('Não foi possível salvar a transação. Tente novamente.')
    },
  })

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (similarCount > 0 && (descriptionChanged || categoryChanged)) {
          setConfirming(true)
        } else {
          save.mutate(false)
        }
      }}
    >
      {show.description !== false && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="transaction-description">Descrição</Label>
          <Input
            id="transaction-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      )}
      {show.category && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="transaction-category">Categoria</Label>
          <NativeSelect
            id="transaction-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {!category && (
              <option value="" disabled>
                Sem categoria
              </option>
            )}
            {category && !categoryNames.includes(category) && (
              <option value={category}>{category}</option>
            )}
            {categoryNames.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      {show.necessity && transaction.amountCents <= 0 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="transaction-necessity">Marca</Label>
          <NativeSelect
            id="transaction-necessity"
            value={necessity ?? ''}
            onChange={(e) =>
              setNecessity(
                (e.target.value || null) as TransactionNecessity | null,
              )
            }
          >
            <option value="">Padrão da categoria</option>
            <option value="ESSENTIAL">Essencial</option>
            <option value="AVOIDABLE">Evitável</option>
            <option value="EMERGENCY">Emergência</option>
          </NativeSelect>
        </div>
      )}
      {show.recurrence && similar.data?.canSaveRecurrence && (
        <CheckboxField
          id="transaction-recurrence"
          checked={isRecurrence || saveRecurrence}
          disabled={isRecurrence}
          onChange={setSaveRecurrence}
        >
          {isRecurrence ? 'Já está nos recorrentes' : 'Salvar como recorrente'}
        </CheckboxField>
      )}
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-md border p-3">
          <p className="text-sm">
            Há outras {similarCount}{' '}
            {similarCount === 1 ? 'transação igual' : 'transações iguais'}{' '}
            (mesmo texto, valor e conta). Aplicar a mudança{' '}
            {similarCount === 1 ? 'nela' : 'nelas'} também?
          </p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => save.mutate(false)}
            >
              Só nesta
            </Button>
            <Button
              type="button"
              disabled={save.isPending}
              onClick={() => save.mutate(true)}
            >
              Confirmar para todas
            </Button>
          </DialogFooter>
        </div>
      ) : (
        <>
          {extraActions}
          <DialogFooter>
            {showCancel && (
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
            )}
            <Button
              type="submit"
              disabled={save.isPending || (requireCategory && !categoryChanged)}
            >
              Salvar
            </Button>
          </DialogFooter>
        </>
      )}
    </form>
  )
}

function CheckboxField({
  id,
  checked,
  disabled,
  onChange,
  children,
}: {
  id: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="checkbox"
        className="size-4 accent-primary"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <Label htmlFor={id} className="font-normal">
        {children}
      </Label>
    </div>
  )
}
