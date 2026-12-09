import {
  getTransactionSimilar,
  saveTransactionRecurrence,
  setTransactionDescription,
  setTransactionNecessity,
  type TransactionNecessity,
} from '@myfinances/core/http/analysis'
import {
  listCategories,
  setTransactionCategory,
} from '@myfinances/core/http/transactions'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { ChoiceChips } from '@/components/choice-chips'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

export interface EditableTransaction {
  id: string
  description: string
  category: string | null
  necessity: TransactionNecessity | null
  amountCents: number
}

export interface FieldVisibility {
  description?: boolean
  category: boolean
  recurrence: boolean
  necessity: boolean
}

interface Props {
  transaction: EditableTransaction
  onClose: () => void
  show: FieldVisibility
  /** Extra actions, rendered above the Cancelar/Salvar buttons. */
  extraActions?: ReactNode
  /** The review queue has its own "Revisar depois", so it hides Cancelar. */
  showCancel?: boolean
  /** Saving makes no sense until a category is chosen (the review queue). */
  requireCategory?: boolean
  /** A manual entry has no bank text to fall back to, so it needs a description. */
  requireDescription?: boolean
  /** Another action of the sheet is running. */
  disabled?: boolean
}

const NECESSITY_OPTIONS = [
  { value: 'DEFAULT', label: 'Padrão da categoria' },
  { value: 'ESSENTIAL', label: 'Essencial' },
  { value: 'AVOIDABLE', label: 'Evitável' },
  { value: 'EMERGENCY', label: 'Emergência' },
] as const

/** Key shared by the sheet's mutations so the sheet locks only on its own work. */
export const TRANSACTION_SHEET_MUTATION = ['transaction-sheet'] as const

const INVALIDATED_KEYS = [
  'analysis',
  'analysis-transactions',
  'transactions',
  'dashboard',
  'recurrences',
  'transaction-similar',
  'transaction-review',
]

const SAVE_FAILED_MESSAGE =
  'Não foi possível salvar a transação. Tente novamente.'

export function TransactionEditForm({
  transaction,
  onClose,
  show,
  extraActions,
  showCancel = true,
  requireCategory = false,
  requireDescription = false,
  disabled = false,
}: Props) {
  const queryClient = useQueryClient()
  const [description, setDescription] = useState(transaction.description)
  const [category, setCategory] = useState(transaction.category ?? '')
  const [necessity, setNecessity] = useState(transaction.necessity)
  // With identical ones and something that applies to them, saving asks first.
  const [confirming, setConfirming] = useState(false)
  const [saveRecurrence, setSaveRecurrence] = useState(false)
  const [descriptionError, setDescriptionError] = useState<string>()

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
  const categoryOptions = (
    category && !categoryNames.includes(category)
      ? [category, ...categoryNames]
      : categoryNames
  ).map((name) => ({ value: name, label: name }))

  const save = useMutation({
    mutationKey: TRANSACTION_SHEET_MUTATION,
    mutationFn: async (applyToSimilar: boolean) => {
      if (descriptionChanged) {
        await setTransactionDescription(
          transaction.id,
          description.trim(),
          applyToSimilar,
        )
      }
      // After the description: the recurrence takes the new name.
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
        INVALIDATED_KEYS.map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
    onError: (error) => {
      console.warn('Failed to save the transaction', error)
      setConfirming(false)
    },
  })

  function submit() {
    if (requireDescription && !description.trim()) {
      setDescriptionError('Descrição obrigatória')
      return
    }
    if (similarCount > 0 && (descriptionChanged || categoryChanged)) {
      setConfirming(true)
    } else {
      save.mutate(false)
    }
  }

  return (
    <View className="gap-4">
      {show.description !== false && (
        <TextField
          label="Descrição"
          value={description}
          onChangeText={(text) => {
            setDescription(text)
            setDescriptionError(undefined)
          }}
          error={descriptionError}
        />
      )}
      {show.category && (
        <ChoiceChips
          label="Categoria"
          options={categoryOptions}
          value={category || undefined}
          onChange={setCategory}
        />
      )}
      {show.necessity && transaction.amountCents <= 0 && (
        <ChoiceChips
          label="Marca"
          options={[...NECESSITY_OPTIONS]}
          value={necessity ?? 'DEFAULT'}
          onChange={(value) => setNecessity(value === 'DEFAULT' ? null : value)}
        />
      )}
      {show.recurrence && similar.data?.canSaveRecurrence && (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={
            isRecurrence ? 'Já está nos recorrentes' : 'Salvar como recorrente'
          }
          accessibilityState={{
            checked: isRecurrence || saveRecurrence,
            disabled: isRecurrence,
          }}
          disabled={isRecurrence}
          onPress={() => setSaveRecurrence((previous) => !previous)}
          className="min-h-11 flex-row items-center gap-2"
        >
          <View
            className={`size-5 items-center justify-center rounded border ${isRecurrence || saveRecurrence ? 'border-primary bg-primary' : 'border-border bg-card'}`}
          >
            {isRecurrence || saveRecurrence ? (
              <Text className="text-xs text-primary-foreground">✓</Text>
            ) : null}
          </View>
          <Text className="font-label text-base text-foreground">
            {isRecurrence
              ? 'Já está nos recorrentes'
              : 'Salvar como recorrente'}
          </Text>
        </Pressable>
      )}
      {save.isError ? <FormError message={SAVE_FAILED_MESSAGE} /> : null}
      {confirming ? (
        <View className="gap-3 rounded-lg border border-border p-3">
          <Text className="font-label text-base text-foreground">
            {`Há outras ${similarCount} ${similarCount === 1 ? 'transação igual' : 'transações iguais'} (mesmo texto, valor e conta). Aplicar a mudança ${similarCount === 1 ? 'nela' : 'nelas'} também?`}
          </Text>
          <SubmitButton
            label="Confirmar para todas"
            loading={save.isPending}
            onPress={() => save.mutate(true)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Só nesta"
            accessibilityState={{ disabled: save.isPending }}
            disabled={save.isPending}
            onPress={() => save.mutate(false)}
            className="min-h-12 items-center justify-center rounded-lg border border-border px-4 disabled:opacity-60"
          >
            <Text className="font-label-strong text-base text-foreground">
              Só nesta
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          {extraActions}
          <SubmitButton
            label="Salvar"
            loading={save.isPending}
            disabled={disabled || (requireCategory && !categoryChanged)}
            onPress={submit}
          />
          {showCancel ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar"
              onPress={onClose}
              className="min-h-11 items-center justify-center"
            >
              <Text className="font-label-strong text-base text-muted-foreground">
                Cancelar
              </Text>
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  )
}
