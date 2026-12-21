import { zodResolver } from '@hookform/resolvers/zod'
import {
  type CardCycleFormValues,
  cardCycleFormSchema,
  cardCycleToInput,
  getApiErrorMessage,
} from '@myfinances/core'
import { updateCardCycle } from '@myfinances/core/http/cards'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { View } from 'react-native'

import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

/** Closing and due day of one card; refreshes the cards and the Home on save. */
export function CardCycleForm({
  accountId,
  initial,
  onSaved,
}: {
  accountId: string
  initial?: { closingDay: number | null; dueDay: number | null }
  onSaved?: () => void
}) {
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<string | null>(null)
  const { control, handleSubmit } = useForm<CardCycleFormValues>({
    resolver: zodResolver(cardCycleFormSchema),
    defaultValues: {
      closingDay: initial?.closingDay?.toString() ?? '',
      dueDay: initial?.dueDay?.toString() ?? '',
    },
  })

  const save = useMutation({
    mutationFn: (values: CardCycleFormValues) =>
      updateCardCycle(accountId, cardCycleToInput(values)),
    onSuccess: async () => {
      await Promise.all(
        ['cards', 'dashboard'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      )
      onSaved?.()
    },
    onError: async (error) => {
      console.warn('Failed to save the card cycle', error)
      setFormError(
        await getApiErrorMessage(
          error,
          'Não foi possível salvar o ciclo. Tente novamente.',
        ),
      )
    },
  })

  const submit = handleSubmit((values) => {
    setFormError(null)
    save.mutate(values)
  })

  const dayField = (name: 'closingDay' | 'dueDay', label: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          label={label}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
          keyboardType="number-pad"
          maxLength={2}
        />
      )}
    />
  )

  return (
    <View className="gap-3">
      {dayField('closingDay', 'Dia de fechamento')}
      {dayField('dueDay', 'Dia de vencimento')}
      <FormError message={formError} />
      <SubmitButton
        label="Salvar"
        loadingLabel="Salvando…"
        loading={save.isPending}
        onPress={() => void submit()}
      />
    </View>
  )
}
