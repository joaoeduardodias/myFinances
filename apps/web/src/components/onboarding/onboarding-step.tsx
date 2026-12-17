import {
  ADVICE_STYLE_QUOTE,
  ADVICE_STYLES,
  BILL_SPLITS,
  GEMINI_NOTICE,
  INCOME_TYPES,
  MARITAL_STATUSES,
  type OnboardingStep,
  OPTION_LABEL,
  type ProfileForm,
  type QuestionKey,
  SUPPORT_PAYMENTS,
} from '@myfinances/core'
import type { ReactNode } from 'react'
import type {
  Control,
  FieldErrors,
  UseFormRegister,
  UseFormWatch,
} from 'react-hook-form'
import { Link } from 'react-router-dom'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

import { ChoiceGroup } from './choice-group'
import { DependentsField } from './dependents-field'

const YES_NO = [
  { value: 'yes', label: 'Sim' },
  { value: 'no', label: 'Não' },
]

const options = <T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
) => values.map((value) => ({ value, label: labels[value] }))

function Notice() {
  return <p className="text-muted-foreground text-xs">{GEMINI_NOTICE}</p>
}

function TextField({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  )
}

/** The questions of one step; the parent decides which are visible. */
export function OnboardingStepFields({
  step,
  control,
  register,
  watch,
  errors,
}: {
  step: OnboardingStep
  control: Control<ProfileForm>
  register: UseFormRegister<ProfileForm>
  watch: UseFormWatch<ProfileForm>
  errors: FieldErrors<ProfileForm>
}) {
  const field: Record<QuestionKey, () => ReactNode> = {
    incomeType: () => (
      <ChoiceGroup
        legend="Como você ganha dinheiro hoje?"
        options={options(INCOME_TYPES, OPTION_LABEL.incomeType)}
        register={register('incomeType')}
        columns
      />
    ),
    incomeVaries: () => (
      <ChoiceGroup
        legend="Sua renda muda muito de um mês para o outro?"
        options={YES_NO}
        register={register('incomeVaries')}
        columns
      />
    ),
    maritalStatus: () => (
      <ChoiceGroup
        legend="Estado civil"
        options={options(MARITAL_STATUSES, OPTION_LABEL.maritalStatus)}
        register={register('maritalStatus')}
      />
    ),
    billSplit: () => (
      <ChoiceGroup
        legend="Como vocês dividem as contas da casa?"
        options={options(BILL_SPLITS, OPTION_LABEL.billSplit)}
        register={register('billSplit')}
        columns
      />
    ),
    dependents: () => (
      <DependentsField control={control} register={register} errors={errors} />
    ),
    supportsSomeone: () => (
      <ChoiceGroup
        legend="Você ajuda alguém que não mora com você todo mês?"
        options={YES_NO}
        register={register('supportsSomeone')}
        columns
      />
    ),
    supportWho: () => (
      <TextField
        id="support-who"
        label="Para quem?"
        error={errors.supportWho?.message}
      >
        <Input
          id="support-who"
          placeholder="Minha mãe"
          {...register('supportWho')}
        />
        <Notice />
      </TextField>
    ),
    supportMonthlyCents: () => (
      <TextField
        id="support-monthly"
        label="Quanto por mês?"
        error={errors.supportMonthly?.message}
      >
        <Input
          id="support-monthly"
          inputMode="decimal"
          placeholder="0,00"
          aria-invalid={Boolean(errors.supportMonthly)}
          {...register('supportMonthly')}
        />
      </TextField>
    ),
    supportPayment: () => (
      <div className="flex flex-col gap-2">
        <ChoiceGroup
          legend="Como você paga?"
          options={options(SUPPORT_PAYMENTS, OPTION_LABEL.supportPayment)}
          register={register('supportPayment')}
          columns
        />
        {watch('supportPayment') === 'BANK' && (
          <p className="text-muted-foreground text-sm">
            Saindo pelo banco, você pode{' '}
            <Link to="/recorrentes" className="text-foreground underline">
              marcar como recorrente
            </Link>{' '}
            e vincular a transação.
          </p>
        )}
      </div>
    ),
    mainGoal: () => (
      <TextField
        id="main-goal"
        label="Se pudesse resolver um único objetivo financeiro hoje, qual seria?"
        error={errors.mainGoal?.message}
      >
        <Textarea
          id="main-goal"
          rows={3}
          maxLength={280}
          {...register('mainGoal')}
        />
        <Notice />
      </TextField>
    ),
    mainGoalDeadline: () => (
      <TextField
        id="main-goal-deadline"
        label="Prazo (opcional)"
        error={errors.mainGoalDeadline?.message}
      >
        <Input
          id="main-goal-deadline"
          type="month"
          {...register('mainGoalDeadline')}
        />
      </TextField>
    ),
    adviceStyle: () => (
      <ChoiceGroup
        legend="Como você prefere que o consultor converse com você?"
        options={ADVICE_STYLES.map((style) => ({
          value: style,
          label: OPTION_LABEL.adviceStyle[style],
          hint: ADVICE_STYLE_QUOTE[style],
        }))}
        register={register('adviceStyle')}
      />
    ),
    worry: () => (
      <TextField
        id="worry"
        label="O que mais te preocupa com dinheiro hoje? (opcional)"
        error={errors.worry?.message}
      >
        <Textarea id="worry" rows={3} maxLength={500} {...register('worry')} />
        <Notice />
      </TextField>
    ),
  }

  return (
    <div className="flex flex-col gap-6">
      {step.questions.map((question) => (
        <div key={question}>{field[question]()}</div>
      ))}
    </div>
  )
}
