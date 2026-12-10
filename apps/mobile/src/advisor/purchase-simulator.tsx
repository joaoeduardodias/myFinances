import { zodResolver } from '@hookform/resolvers/zod'
import {
  type PurchaseForm,
  purchaseFormSchema,
  toSimulationInput,
} from '@myfinances/core'
import {
  createSimulation,
  type PurchaseSimulation,
  type SimulationInput,
} from '@myfinances/core/http/advisor'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Text, View } from 'react-native'

import { ChoiceChips } from '@/components/choice-chips'
import { DateField } from '@/components/date-field'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

export const SIMULATIONS_KEY = ['advisor-simulations'] as const

const EMPTY: PurchaseForm = {
  description: '',
  total: '',
  installments: '1',
  paymentMethod: 'CASH',
  firstDueDate: '',
}

const METHOD_OPTIONS = [
  { value: 'CASH', label: 'À vista ou Pix' },
  { value: 'CARD', label: 'Cartão' },
  { value: 'BOOKLET', label: 'Carnê ou boleto' },
] as const

export function PurchaseSimulator() {
  const queryClient = useQueryClient()
  const [failed, setFailed] = useState(false)
  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: EMPTY,
  })
  const method = watch('paymentMethod')

  const create = useMutation({
    mutationFn: (input: SimulationInput) => createSimulation(input),
    onMutate: () => setFailed(false),
    onSuccess: ({ simulation }) => {
      queryClient.setQueryData<{ simulations: PurchaseSimulation[] }>(
        SIMULATIONS_KEY,
        (old) => ({
          simulations: [simulation, ...(old?.simulations ?? [])],
        }),
      )
      reset(EMPTY)
    },
    onError: () => setFailed(true),
  })

  return (
    <View className="gap-4 rounded-xl border border-border bg-card p-4">
      <Text
        accessibilityRole="header"
        className="font-display text-lg text-foreground"
      >
        Posso comprar?
      </Text>
      <Text className="font-label text-sm text-muted-foreground">
        O app calcula com os seus números; o consultor só comenta se você pedir.
      </Text>
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextField
            label="O que vai comprar"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.description?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="total"
        render={({ field }) => (
          <TextField
            label="Valor total"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            keyboardType="decimal-pad"
            error={errors.total?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="paymentMethod"
        render={({ field }) => (
          <ChoiceChips
            label="Forma de pagamento"
            options={[...METHOD_OPTIONS]}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      {method !== 'CASH' ? (
        <Controller
          control={control}
          name="installments"
          render={({ field }) => (
            <TextField
              label="Parcelas"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              keyboardType="number-pad"
              error={errors.installments?.message}
            />
          )}
        />
      ) : null}
      {method === 'BOOKLET' ? (
        <Controller
          control={control}
          name="firstDueDate"
          render={({ field }) => (
            <DateField
              label="Primeiro vencimento"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={errors.firstDueDate?.message}
            />
          )}
        />
      ) : null}
      <FormError
        message={failed ? 'Não foi possível simular. Tente novamente.' : null}
      />
      <SubmitButton
        label="Simular"
        loadingLabel="Simulando…"
        loading={create.isPending}
        onPress={handleSubmit((form) => create.mutate(toSimulationInput(form)))}
      />
    </View>
  )
}
