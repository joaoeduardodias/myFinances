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
import { Loader2Icon } from 'lucide-react'
import { useState } from 'react'
import { Controller, type FieldError, useForm } from 'react-hook-form'

import { NativeSelect } from '@/components/native-select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { zodResolver } from '@/lib/zod-resolver'

import { GoalSimulator } from './goal-simulator'
import { GoalSourcePicker } from './goal-source-picker'
import { centsToInput, useGoalsList } from './goal-utils'

const CATEGORIES = Object.keys(GOAL_CATEGORY_LABELS) as GoalCategory[]

function FieldMessage({ id, error }: { id: string; error?: FieldError }) {
  if (!error) return null
  return (
    <p id={id} role="alert" className="text-destructive text-sm">
      {error.message}
    </p>
  )
}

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
 * and switching mode asks first (the stored deposits stop counting while linked).
 */
export function GoalForm({
  goal,
  prefill,
  submitLabel,
  onSubmit,
}: {
  goal?: SavingsGoal
  /** Name and deadline suggested by a link (new goals only). */
  prefill?: { name: string; deadline: string }
  submitLabel: string
  onSubmit: (input: GoalInput) => Promise<unknown>
}) {
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmMode, setConfirmMode] = useState(false)
  const goals = useGoalsList()
  const currentMonth = todayInSaoPaulo().slice(0, 7)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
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

  const submit = handleSubmit(async (values) => {
    if (modeChanged && !confirmMode) {
      setFormError('Confirme a troca de modo antes de salvar.')
      return
    }
    setFormError(null)
    try {
      await onSubmit(toGoalInput(values))
    } catch (error) {
      setFormError(
        await getApiErrorMessage(error, 'Não foi possível salvar a meta.'),
      )
    }
  })

  const savedCents = goal
    ? goal.savedCents
    : mode === 'MANUAL'
      ? (parseReaisToCents(initial) ?? 0)
      : 0

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="goal-name">Nome da meta</Label>
          <Input
            id="goal-name"
            placeholder="Ex.: Viagem, reserva de emergência"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'goal-name-error' : undefined}
            {...register('name')}
          />
          <FieldMessage id="goal-name-error" error={errors.name} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="goal-category">Categoria</Label>
          <NativeSelect id="goal-category" {...register('category')}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {GOAL_CATEGORY_LABELS[c]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="goal-target">Valor-alvo</Label>
          <Input
            id="goal-target"
            inputMode="decimal"
            placeholder="R$ 0,00"
            aria-invalid={!!errors.target}
            aria-describedby={errors.target ? 'goal-target-error' : undefined}
            {...register('target')}
          />
          <FieldMessage id="goal-target-error" error={errors.target} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="goal-deadline">Prazo</Label>
          <Input
            id="goal-deadline"
            type="month"
            aria-invalid={!!errors.deadline}
            aria-describedby={
              errors.deadline ? 'goal-deadline-error' : undefined
            }
            {...register('deadline')}
          />
          <FieldMessage id="goal-deadline-error" error={errors.deadline} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="goal-monthly">Aporte por mês</Label>
          <Input
            id="goal-monthly"
            inputMode="decimal"
            placeholder="R$ 0,00"
            aria-invalid={!!errors.monthly}
            aria-describedby={errors.monthly ? 'goal-monthly-error' : undefined}
            {...register('monthly')}
          />
          <FieldMessage id="goal-monthly-error" error={errors.monthly} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="goal-rate">Rendimento ao ano (%)</Label>
          <Input
            id="goal-rate"
            inputMode="decimal"
            placeholder="Opcional, ex.: 10,65"
            aria-invalid={!!errors.rate}
            aria-describedby={errors.rate ? 'goal-rate-error' : undefined}
            {...register('rate')}
          />
          <FieldMessage id="goal-rate-error" error={errors.rate} />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Como acompanhar</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['MANUAL', 'À mão'],
              ['LINKED', 'Ligada à Pluggy'],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="has-[:checked]:border-primary flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <input
                type="radio"
                value={value}
                className="accent-current"
                {...register('mode')}
              />
              {label}
            </label>
          ))}
        </div>
        {modeChanged && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={confirmMode}
              onChange={(e) => setConfirmMode(e.target.checked)}
            />
            {mode === 'LINKED'
              ? 'Entendi: os aportes lançados à mão ficam guardados, mas deixam de contar enquanto a meta estiver ligada.'
              : 'Entendi: a meta deixa de seguir o saldo da Pluggy e passa a somar os aportes lançados à mão.'}
          </label>
        )}
      </fieldset>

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
      ) : (
        !goal && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="goal-initial">Quanto você já tem?</Label>
            <Input
              id="goal-initial"
              inputMode="decimal"
              placeholder="Opcional"
              aria-invalid={!!errors.initial}
              aria-describedby={
                errors.initial ? 'goal-initial-error' : undefined
              }
              {...register('initial')}
            />
            <FieldMessage id="goal-initial-error" error={errors.initial} />
          </div>
        )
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

      {formError && (
        <p role="alert" className="text-destructive text-sm">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="self-start">
        {isSubmitting && <Loader2Icon className="animate-spin" aria-hidden />}
        {submitLabel}
      </Button>
    </form>
  )
}
