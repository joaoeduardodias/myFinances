import { zodResolver } from '@hookform/resolvers/zod'
import {
  GOAL_CATEGORY_LABELS,
  type GoalForm as GoalFormValues,
  getApiErrorMessage,
  goalFormSchema,
  parsePercent,
  parseReaisToCents,
  todayInSaoPaulo,
  toGoalInput,
} from '@myfinances/core'
import type {
  GoalCategory,
  GoalInput,
  SavingsGoal,
} from '@myfinances/core/http/goals'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Pressable, Text, View } from 'react-native'

import { ChoiceChips } from '@/components/choice-chips'
import { FormError } from '@/components/form-error'
import { MonthField } from '@/components/month-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'

import { GoalSimulator } from './goal-simulator'
import { GoalSourcePicker } from './goal-source-picker'
import { centsToInput, useGoalsList } from './goal-ui'

const CATEGORY_OPTIONS = (
  Object.keys(GOAL_CATEGORY_LABELS) as GoalCategory[]
).map((value) => ({
  value,
  label: GOAL_CATEGORY_LABELS[value],
}))

const MODE_OPTIONS = [
  { value: 'MANUAL', label: 'À mão' },
  { value: 'LINKED', label: 'Ligada à Pluggy' },
] as const

function initialValues(
  goal?: SavingsGoal,
  prefill?: { name: string; deadline: string },
): GoalFormValues {
  return {
    name: goal?.name ?? prefill?.name ?? '',
    category: goal?.category ?? 'TRAVEL',
    target: goal ? centsToInput(goal.targetCents) : '',
    deadline: goal?.deadlineMonth ?? prefill?.deadline ?? '',
    monthly: goal?.monthlyCents ? centsToInput(goal.monthlyCents) : '',
    rate: goal?.annualRate
      ? String(Math.round(goal.annualRate * 10_000) / 100).replace('.', ',')
      : '',
    mode: goal?.mode ?? 'MANUAL',
    initial: '',
    sources: (goal?.sources ?? []).map((s) =>
      s.kind === 'INVESTMENT' ? { investmentId: s.id } : { accountId: s.id },
    ),
  }
}

/**
 * Create or edit a goal. `goal` present means edit: no "already have" field,
 * and switching mode asks first (stored deposits stop counting while linked).
 */
export function GoalForm({
  goal,
  prefill,
  submitLabel,
  onSubmit,
}: {
  goal?: SavingsGoal
  /** New goal started from the onboarding's main goal. */
  prefill?: { name: string; deadline: string }
  submitLabel: string
  onSubmit: (input: GoalInput) => Promise<unknown>
}) {
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmMode, setConfirmMode] = useState(false)
  const goals = useGoalsList()
  const currentMonth = todayInSaoPaulo().slice(0, 7)
  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<GoalFormValues>({
    resolver: zodResolver(goalFormSchema),
    defaultValues: initialValues(goal, prefill),
  })
  const [mode, target, monthly, deadline, rate, initial] = watch([
    'mode',
    'target',
    'monthly',
    'deadline',
    'rate',
    'initial',
  ])
  const modeChanged = goal !== undefined && mode !== goal.mode
  const savedCents = goal
    ? goal.savedCents
    : mode === 'MANUAL'
      ? (parseReaisToCents(initial) ?? 0)
      : 0

  const submit = handleSubmit(async (values) => {
    if (modeChanged && !confirmMode) {
      setFormError('Confirme a troca de modo antes de salvar.')
      return
    }
    setFormError(null)
    try {
      await onSubmit(toGoalInput(values))
    } catch (error) {
      console.warn('Failed to save the goal', error)
      setFormError(
        await getApiErrorMessage(error, 'Não foi possível salvar a meta.'),
      )
    }
  })

  const moneyField = (
    name: 'target' | 'monthly' | 'initial',
    label: string,
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <TextField
          label={label}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={errors[name]?.message}
          keyboardType="decimal-pad"
          autoComplete="off"
        />
      )}
    />
  )

  return (
    <View className="gap-4">
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextField
            label="Nome da meta"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.name?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <ChoiceChips
            label="Categoria"
            options={CATEGORY_OPTIONS}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      {moneyField('target', 'Valor-alvo')}
      <Controller
        control={control}
        name="deadline"
        render={({ field }) => (
          <MonthField
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={errors.deadline?.message}
          />
        )}
      />
      {moneyField('monthly', 'Aporte por mês')}
      <Controller
        control={control}
        name="rate"
        render={({ field }) => (
          <TextField
            label="Rendimento ao ano (%)"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.rate?.message}
            keyboardType="decimal-pad"
            autoComplete="off"
          />
        )}
      />
      <Controller
        control={control}
        name="mode"
        render={({ field }) => (
          <ChoiceChips
            label="Como acompanhar"
            options={[...MODE_OPTIONS]}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      {modeChanged ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: confirmMode }}
          onPress={() => setConfirmMode((v) => !v)}
          className="min-h-11 flex-row items-start gap-2"
        >
          <View
            className={`mt-0.5 size-5 items-center justify-center rounded border ${confirmMode ? 'border-primary bg-primary' : 'border-border bg-card'}`}
          >
            {confirmMode ? (
              <Text className="text-xs text-primary-foreground">✓</Text>
            ) : null}
          </View>
          <Text className="flex-1 font-label text-sm text-foreground">
            {mode === 'LINKED'
              ? 'Entendi: os aportes lançados à mão ficam guardados, mas deixam de contar enquanto a meta estiver ligada.'
              : 'Entendi: a meta deixa de seguir o saldo da Pluggy e passa a somar os aportes lançados à mão.'}
          </Text>
        </Pressable>
      ) : null}
      {mode === 'LINKED' ? (
        <Controller
          control={control}
          name="sources"
          render={({ field }) => (
            <GoalSourcePicker
              goalId={goal?.id}
              value={field.value}
              onChange={field.onChange}
              error={errors.sources?.message}
            />
          )}
        />
      ) : goal ? null : (
        moneyField('initial', 'Quanto você já tem?')
      )}
      <GoalSimulator
        savedCents={savedCents}
        target={target}
        monthly={monthly}
        deadline={deadline}
        annualRate={rate.trim() ? parsePercent(rate) : null}
        currentMonth={currentMonth}
        freeSurplusCents={goals.data?.freeSurplusCents ?? null}
        onUseMonthly={(cents) =>
          setValue('monthly', centsToInput(cents), { shouldValidate: true })
        }
      />
      <FormError message={formError} />
      <SubmitButton
        label={submitLabel}
        loading={isSubmitting}
        onPress={submit}
      />
    </View>
  )
}
