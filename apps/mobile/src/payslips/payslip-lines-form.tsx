import { zodResolver } from '@hookform/resolvers/zod'
import {
  getApiErrorMessage,
  PAYSLIP_LINE_KINDS,
  type PayslipLinesFormValues,
  payslipLinesFormSchema,
  payslipLinesToInput,
  payslipToFormValues,
} from '@myfinances/core'
import {
  type PayslipLine,
  type PayslipLinesInput,
  savePayslipLines,
} from '@myfinances/core/http/payslips'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useFieldArray, useForm } from 'react-hook-form'
import { Alert, Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

/** Manual entry of a payslip's totals and lines, like the web editor. */
export function PayslipLinesForm({
  payslipId,
  grossCents,
  netCents,
  lines,
}: {
  payslipId: string
  grossCents: number | null
  netCents: number | null
  lines: PayslipLine[]
}) {
  const queryClient = useQueryClient()
  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<PayslipLinesFormValues>({
    resolver: zodResolver(payslipLinesFormSchema),
    defaultValues: payslipToFormValues({
      payslip: { grossCents, netCents },
      lines,
    }),
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' })
  const watched = watch('lines')

  const save = useMutation({
    mutationFn: (input: PayslipLinesInput) =>
      savePayslipLines(payslipId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payslips'] }),
        queryClient.invalidateQueries({ queryKey: ['payslip', payslipId] }),
      ])
      Alert.alert('Holerites', 'Valores salvos')
    },
    onError: async (error) => {
      console.warn('Failed to save the payslip lines', error)
      Alert.alert(
        'Holerites',
        await getApiErrorMessage(
          error,
          'Não foi possível salvar. Tente novamente.',
        ),
      )
    },
  })

  const submit = handleSubmit((values) =>
    save.mutate(payslipLinesToInput(values)),
  )

  return (
    <View className="gap-6">
      <View className="gap-4">
        <Controller
          control={control}
          name="gross"
          render={({ field }) => (
            <TextField
              label="Bruto (R$)"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.gross?.message}
              keyboardType="decimal-pad"
              placeholder="0,00"
              autoComplete="off"
            />
          )}
        />
        <Controller
          control={control}
          name="net"
          render={({ field }) => (
            <TextField
              label="Líquido (R$)"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.net?.message}
              keyboardType="decimal-pad"
              placeholder="0,00"
              autoComplete="off"
            />
          )}
        />
      </View>

      {PAYSLIP_LINE_KINDS.map(({ kind, singular, title }) => {
        const rows = fields
          .map((field, index) => ({ field, index }))
          .filter(({ index }) => watched?.[index]?.kind === kind)
        return (
          <View key={kind} className="gap-3">
            <Text
              accessibilityRole="header"
              className="font-label-strong text-base text-foreground"
            >
              {title}
            </Text>
            {rows.map(({ field, index }, n) => {
              const row = errors.lines?.[index]
              return (
                <View
                  key={field.id}
                  className="gap-2 rounded-lg border border-border bg-card p-3"
                >
                  <Controller
                    control={control}
                    name={`lines.${index}.description`}
                    render={({ field: f }) => (
                      <TextField
                        label={`Descrição do ${singular} ${n + 1}`}
                        value={f.value}
                        onChangeText={f.onChange}
                        onBlur={f.onBlur}
                        error={row?.description?.message}
                        autoComplete="off"
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name={`lines.${index}.reference`}
                    render={({ field: f }) => (
                      <TextField
                        label={`Referência do ${singular} ${n + 1}`}
                        value={f.value}
                        onChangeText={f.onChange}
                        onBlur={f.onBlur}
                        autoComplete="off"
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name={`lines.${index}.amount`}
                    render={({ field: f }) => (
                      <TextField
                        label={`Valor do ${singular} ${n + 1}`}
                        value={f.value}
                        onChangeText={f.onChange}
                        onBlur={f.onBlur}
                        error={row?.amount?.message}
                        keyboardType="decimal-pad"
                        placeholder="0,00"
                        autoComplete="off"
                      />
                    )}
                  />
                  <ActionButton
                    label="Remover"
                    accessibilityLabel={`Remover ${singular} ${n + 1}`}
                    tone="destructive"
                    onPress={() => remove(index)}
                  />
                </View>
              )
            })}
            <ActionButton
              label={`Adicionar ${singular}`}
              onPress={() =>
                append({ kind, description: '', reference: '', amount: '' })
              }
            />
          </View>
        )
      })}

      <SubmitButton
        label="Salvar valores"
        loading={save.isPending}
        onPress={submit}
      />
    </View>
  )
}
