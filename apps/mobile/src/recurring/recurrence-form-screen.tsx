import { zodResolver } from '@hookform/resolvers/zod'
import {
  canBePayroll,
  changedRecurrenceFields,
  defaultPayrollSource,
  getApiErrorMessage,
  isPayroll,
  RECURRENCE_KIND_LABELS,
  type RecurrenceFormValues,
  recurrenceCreateInput,
  recurrenceFormSchema,
  recurrenceRuleInput,
  recurrenceToFormValues,
} from '@myfinances/core'
import {
  createRecurrence,
  type DayRule,
  listRecurrences,
  type NonBusinessDayPolicy,
  type Recurrence,
  type RecurrenceDirection,
  type RecurrenceKind,
  updateRecurrence,
} from '@myfinances/core/http/recurrences'
import { listAccounts } from '@myfinances/core/http/transactions'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { ActivityIndicator, ScrollView, Switch, Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { ChoiceChips } from '@/components/choice-chips'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { BackLink } from '@/goals/goal-ui'

const INVALIDATED_KEYS = ['recurrences', 'recurrence', 'dashboard']

const KIND_OPTIONS = (
  Object.keys(RECURRENCE_KIND_LABELS) as RecurrenceKind[]
).map((value) => ({ value, label: RECURRENCE_KIND_LABELS[value] }))

const DIRECTION_OPTIONS: { value: RecurrenceDirection; label: string }[] = [
  { value: 'OUT', label: 'Saída' },
  { value: 'IN', label: 'Entrada' },
]

const RULE_OPTIONS: { value: DayRule; label: string }[] = [
  { value: 'DAY_OF_MONTH', label: 'Todo dia X' },
  { value: 'NTH_BUSINESS_DAY', label: 'Nº dia útil' },
]

const POLICY_OPTIONS: { value: NonBusinessDayPolicy; label: string }[] = [
  { value: 'ANTICIPATE', label: 'Antecipar' },
  { value: 'POSTPONE', label: 'Adiar' },
  { value: 'KEEP', label: 'Manter' },
]

function Hint({ children }: { children: string }) {
  return (
    <Text className="font-label text-xs text-muted-foreground">{children}</Text>
  )
}

function RecurrenceForm({
  recurrence,
  recurrences,
}: {
  recurrence?: Recurrence
  recurrences: Recurrence[]
}) {
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<string | null>(null)
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: listAccounts })
  // The earnings an installment taken from payroll can come out of.
  const incomes = recurrences.filter(
    (r) =>
      r.kind === 'MONTHLY' && r.direction === 'IN' && r.status === 'CONFIRMED',
  )

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RecurrenceFormValues>({
    resolver: zodResolver(recurrenceFormSchema),
    defaultValues: recurrenceToFormValues(recurrence),
  })
  const [kind, direction, dayRule, payrollSourceId] = watch([
    'kind',
    'direction',
    'dayRule',
    'payrollSourceId',
  ])
  const payroll = isPayroll({ kind, direction, payroll: watch('payroll') })
  const fallbackSource = defaultPayrollSource(incomes)
  const followsSalary =
    payroll && incomes.some((income) => income.id === payrollSourceId)
  // Direction identifies the recurrence (never changes on edit); payroll is always an outflow.
  const directionLocked = recurrence !== undefined || payroll

  // Without a choice, the main salary (the one the API would use).
  useEffect(() => {
    if (payroll && payrollSourceId === '' && fallbackSource) {
      setValue('payrollSourceId', fallbackSource.id)
    }
  }, [payroll, payrollSourceId, fallbackSource, setValue])

  const submit = handleSubmit(async (data) => {
    setFormError(null)
    // On payroll the due date is the one of the salary it is taken from.
    const salary = isPayroll(data)
      ? incomes.find((i) => i.id === data.payrollSourceId)
      : undefined
    try {
      if (recurrence) {
        // Only a suggestion becomes confirmed; the direction never changes.
        await updateRecurrence(recurrence.id, {
          ...recurrenceRuleInput(data, salary),
          ...(recurrence.status === 'SUGGESTED' && {
            status: 'CONFIRMED' as const,
          }),
          ...changedRecurrenceFields(recurrence, data),
        })
      } else {
        await createRecurrence(recurrenceCreateInput(data, salary))
      }
    } catch (error) {
      console.warn('Failed to save the recurrence', error)
      setFormError(
        await getApiErrorMessage(
          error,
          'Não foi possível salvar. Tente novamente.',
        ),
      )
      return
    }
    await Promise.all(
      INVALIDATED_KEYS.map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    )
    router.back()
  })

  // The projection ignores card recurrences; the current one stays so it does not vanish on edit.
  const accountOptions = accounts.data
    ?.filter(
      (a) =>
        a.type === 'BANK' ||
        a.type === 'WALLET' ||
        a.id === recurrence?.accountId,
    )
    .map((a) => ({ value: a.id, label: a.name }))

  return (
    <View className="gap-4">
      <Controller
        control={control}
        name="kind"
        render={({ field }) => (
          <ChoiceChips
            label="Tipo"
            options={KIND_OPTIONS}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      {directionLocked ? (
        <View className="gap-1.5">
          <Text className="font-label-strong text-sm text-foreground">
            Direção
          </Text>
          <Text className="font-label text-base text-foreground">
            {direction === 'IN' ? 'Entrada' : 'Saída'}
          </Text>
          <Hint>
            {recurrence
              ? 'Não muda depois de criado.'
              : 'Desconto em folha é sempre saída.'}
          </Hint>
        </View>
      ) : (
        <Controller
          control={control}
          name="direction"
          render={({ field }) => (
            <ChoiceChips
              label="Direção"
              options={DIRECTION_OPTIONS}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}

      {canBePayroll({ kind, direction }) && (
        <Controller
          control={control}
          name="payroll"
          render={({ field }) => (
            <View className="flex-row items-start gap-3">
              <Switch
                accessibilityRole="switch"
                accessibilityLabel="Descontado em folha"
                value={field.value}
                onValueChange={field.onChange}
              />
              <View className="flex-1 gap-0.5">
                <Text className="font-label-strong text-sm text-foreground">
                  Descontado em folha
                </Text>
                <Hint>
                  Já vem abatido do salário: o crédito do salário é vinculado e
                  o valor fica fora do "A pagar".
                </Hint>
              </View>
            </View>
          )}
        />
      )}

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

      {kind !== 'EXTERNAL' && !payroll && (
        <View className="gap-1.5">
          {accountOptions ? (
            <Controller
              control={control}
              name="accountId"
              render={({ field }) => (
                <ChoiceChips
                  label="Conta"
                  options={[
                    { value: '', label: 'Qualquer conta' },
                    ...accountOptions,
                  ]}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          ) : (
            <>
              <Text className="font-label-strong text-sm text-foreground">
                Conta
              </Text>
              <Text className="font-label text-sm text-muted-foreground">
                Carregando contas…
              </Text>
            </>
          )}
          <Hint>
            Só informação: o vínculo vale para transações de qualquer conta.
          </Hint>
        </View>
      )}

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
            placeholder="0,00"
            autoComplete="off"
          />
        )}
      />

      {kind === 'LOAN' && (
        <Controller
          control={control}
          name="remaining"
          render={({ field }) => (
            <TextField
              label="Parcelas que faltam"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.remaining?.message}
              keyboardType="number-pad"
              placeholder="Opcional"
              autoComplete="off"
            />
          )}
        />
      )}

      {payroll && incomes.length > 0 && (
        <View className="gap-1.5">
          <Controller
            control={control}
            name="payrollSourceId"
            render={({ field }) => (
              <ChoiceChips
                label="Descontado de"
                options={incomes.map((i) => ({
                  value: i.id,
                  label: i.description,
                }))}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <Hint>
            Vence junto com ele e o crédito é vinculado sozinho a cada mês.
          </Hint>
        </View>
      )}

      {!followsSalary && (
        <>
          <Controller
            control={control}
            name="dayRule"
            render={({ field }) => (
              <ChoiceChips
                label="Regra"
                options={RULE_OPTIONS}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <Controller
            control={control}
            name="dayValue"
            render={({ field }) => (
              <TextField
                label="Dia"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={errors.dayValue?.message}
                keyboardType="number-pad"
                autoComplete="off"
              />
            )}
          />
        </>
      )}

      {!followsSalary && dayRule === 'DAY_OF_MONTH' && (
        <Controller
          control={control}
          name="policy"
          render={({ field }) => (
            <ChoiceChips
              label="Se cair em fim de semana ou feriado"
              options={POLICY_OPTIONS}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}

      <FormError message={formError} />
      <SubmitButton
        label="Salvar"
        loadingLabel="Salvando…"
        loading={isSubmitting}
        onPress={submit}
      />
    </View>
  )
}

function screenTitle(recurrence?: Recurrence) {
  if (recurrence?.status === 'SUGGESTED') return 'Confirmar recorrente'
  return recurrence ? 'Editar recorrente' : 'Novo recorrente'
}

/** Create a recurrence, or edit/confirm the one in the optional `id` param. */
export function RecurrenceFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const recurrences = useQuery({
    queryKey: ['recurrences'],
    queryFn: listRecurrences,
  })
  const recurrence = id ? recurrences.data?.find((r) => r.id === id) : undefined

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
    >
      <View className="gap-1">
        <BackLink onPress={() => router.back()} />
        <Text
          accessibilityRole="header"
          className="font-display text-2xl text-foreground"
        >
          {screenTitle(recurrence)}
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          O que se repete todo mês: conta, recebimento, empréstimo ou algo fora
          da Pluggy.
        </Text>
      </View>
      {recurrences.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando" />
      ) : recurrences.isError ? (
        <View className="gap-2">
          <FormError message="Não foi possível carregar os recorrentes." />
          <ActionButton
            label="Tentar novamente"
            onPress={() => void recurrences.refetch()}
          />
        </View>
      ) : id && !recurrence ? (
        <FormError message="Recorrente não encontrado." />
      ) : (
        <RecurrenceForm
          recurrence={recurrence}
          recurrences={recurrences.data}
        />
      )}
    </ScrollView>
  )
}
