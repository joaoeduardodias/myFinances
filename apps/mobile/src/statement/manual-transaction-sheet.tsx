import { zodResolver } from '@hookform/resolvers/zod'
import {
  formatBrDate,
  getApiErrorMessage,
  isRealIsoDate,
  type ManualTransactionForm,
  manualTransactionSchema,
  parseBrDate,
  todayInSaoPaulo,
  toManualTransactionInput,
} from '@myfinances/core'
import {
  createManualTransaction,
  listCategories,
  type ManualTransactionInput,
} from '@myfinances/core/http/transactions'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { View } from 'react-native'

import { BottomSheet } from '@/components/bottom-sheet'
import { ChoiceChips } from '@/components/choice-chips'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

const KIND_OPTIONS = [
  { value: 'expense', label: 'Saída' },
  { value: 'income', label: 'Entrada' },
] as const

const INVALIDATED_KEYS = [
  'transactions',
  'dashboard',
  'accounts',
  'notifications',
]

const CREATE_FAILED_MESSAGE = 'Não foi possível lançar. Tente novamente.'

function emptyForm(): ManualTransactionForm {
  return {
    kind: 'expense',
    date: todayInSaoPaulo(),
    description: '',
    amount: '',
    category: '',
  }
}

/**
 * dd/mm/aaaa for the person, ISO in the form. A text that is not a real date
 * becomes a marker the schema rejects: passing it as typed would let an ISO
 * text typed in this field through.
 */
const NOT_A_DATE = 'not-a-date'

function DateInput({
  value,
  onChange,
  onBlur,
  error,
}: {
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  error?: string
}) {
  const [text, setText] = useState(formatBrDate(value))
  // Follow the form when it changes under the field (reset on reopening).
  useEffect(() => {
    if (isRealIsoDate(value) && parseBrDate(text) !== value) {
      setText(formatBrDate(value))
    }
  }, [value, text])

  return (
    <TextField
      label="Data"
      value={text}
      onChangeText={(next) => {
        setText(next)
        onChange(parseBrDate(next) ?? (next.trim() ? NOT_A_DATE : ''))
      }}
      onBlur={onBlur}
      error={error}
      autoCapitalize="none"
      autoComplete="off"
      keyboardType="numbers-and-punctuation"
    />
  )
}

interface ManualTransactionSheetProps {
  visible: boolean
  onClose: () => void
}

export function ManualTransactionSheet({
  visible,
  onClose,
}: ManualTransactionSheetProps) {
  const queryClient = useQueryClient()
  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ManualTransactionForm>({
    resolver: zodResolver(manualTransactionSchema),
    defaultValues: emptyForm(),
  })
  const [formError, setFormError] = useState<string | null>(null)
  const isIncome = watch('kind') === 'income'
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
    enabled: visible,
  })

  const create = useMutation({
    mutationFn: (input: ManualTransactionInput) =>
      createManualTransaction(input),
    onMutate: () => setFormError(null),
    onSuccess: async () => {
      await Promise.all(
        INVALIDATED_KEYS.map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      )
      onClose()
    },
    onError: async (error) => {
      console.warn('Failed to create the entry', error)
      setFormError(await getApiErrorMessage(error, CREATE_FAILED_MESSAGE))
    },
  })

  // Reopening starts from scratch, with today's date.
  useEffect(() => {
    if (!visible) {
      reset(emptyForm())
      setFormError(null)
    }
  }, [visible, reset])

  function onSubmit(data: ManualTransactionForm) {
    const input = toManualTransactionInput(data)
    if (input) create.mutate(input)
  }

  return (
    <BottomSheet visible={visible} title="Lançar manualmente" onClose={onClose}>
      <Controller
        control={control}
        name="kind"
        render={({ field }) => (
          <ChoiceChips
            label="Tipo"
            options={[...KIND_OPTIONS]}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="amount"
        render={({ field }) => (
          <TextField
            label="Valor (R$)"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.amount?.message}
            keyboardType="decimal-pad"
            autoComplete="off"
          />
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextField
            label="Descrição"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.description?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="date"
        render={({ field }) => (
          <DateInput
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={errors.date?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <ChoiceChips
            label="Categoria"
            options={(categories.data ?? []).map((name) => ({
              value: name,
              label: name,
            }))}
            value={field.value || undefined}
            // Tapping the chosen one again clears it: the category is optional.
            onChange={(name) =>
              field.onChange(name === field.value ? '' : name)
            }
          />
        )}
      />
      <View className="gap-2">
        <FormError message={formError} />
        <SubmitButton
          label={isIncome ? 'Lançar entrada' : 'Lançar saída'}
          loadingLabel="Lançando…"
          loading={create.isPending}
          onPress={handleSubmit(onSubmit)}
        />
      </View>
    </BottomSheet>
  )
}
