import {
  ADVICE_STYLE_QUOTE,
  ADVICE_STYLES,
  type AdviceStyle,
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
import {
  type Control,
  Controller,
  type FieldErrors,
  type FieldPath,
  type UseFormWatch,
} from 'react-hook-form'
import { Pressable, Text, View } from 'react-native'

import { ChoiceChips } from '@/components/choice-chips'
import { MonthField } from '@/components/month-field'
import { TextField } from '@/components/text-field'

import { DependentsField } from './dependents-field'

const YES_NO = [
  { value: 'yes' as const, label: 'Sim' },
  { value: 'no' as const, label: 'Não' },
]

const options = <T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
) => values.map((value) => ({ value, label: labels[value] }))

function Notice() {
  return (
    <Text className="font-label text-xs text-muted-foreground">
      {GEMINI_NOTICE}
    </Text>
  )
}

function StyleCards({
  value,
  onChange,
}: {
  value: AdviceStyle | ''
  onChange: (v: AdviceStyle) => void
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Estilo do consultor"
      className="gap-2"
    >
      <Text className="font-label-strong text-sm text-foreground">
        Como você prefere que o consultor converse com você?
      </Text>
      {ADVICE_STYLES.map((style) => {
        const selected = value === style
        return (
          <Pressable
            key={style}
            accessibilityRole="radio"
            accessibilityLabel={OPTION_LABEL.adviceStyle[style]}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(style)}
            className={`gap-1 rounded-xl border p-4 ${selected ? 'border-primary bg-primary/10' : 'border-border bg-card'}`}
          >
            <Text className="font-label-strong text-base text-foreground">
              {OPTION_LABEL.adviceStyle[style]}
            </Text>
            <Text className="font-label text-sm text-muted-foreground">
              {ADVICE_STYLE_QUOTE[style]}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** The questions of one step; the parent decides which are visible. */
export function OnboardingStepFields({
  step,
  control,
  watch,
  errors,
}: {
  step: OnboardingStep
  control: Control<ProfileForm>
  watch: UseFormWatch<ProfileForm>
  errors: FieldErrors<ProfileForm>
}) {
  const choice = <N extends FieldPath<ProfileForm>, T extends string>(
    name: N,
    label: string,
    choices: { value: T; label: string }[],
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <ChoiceChips
          label={label}
          options={choices}
          value={(field.value as T | '') || undefined}
          onChange={field.onChange}
        />
      )}
    />
  )
  const text = (
    name: 'supportWho' | 'supportMonthly' | 'mainGoal' | 'worry',
    label: string,
    extra: object = {},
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
          {...extra}
        />
      )}
    />
  )

  const fields: Record<QuestionKey, () => ReactNode> = {
    incomeType: () =>
      choice(
        'incomeType',
        'Como você ganha dinheiro hoje?',
        options(INCOME_TYPES, OPTION_LABEL.incomeType),
      ),
    incomeVaries: () =>
      choice(
        'incomeVaries',
        'Sua renda muda muito de um mês para o outro?',
        YES_NO,
      ),
    maritalStatus: () =>
      choice(
        'maritalStatus',
        'Estado civil',
        options(MARITAL_STATUSES, OPTION_LABEL.maritalStatus),
      ),
    billSplit: () =>
      choice(
        'billSplit',
        'Como vocês dividem as contas da casa?',
        options(BILL_SPLITS, OPTION_LABEL.billSplit),
      ),
    dependents: () => <DependentsField control={control} errors={errors} />,
    supportsSomeone: () =>
      choice(
        'supportsSomeone',
        'Você ajuda alguém que não mora com você todo mês?',
        YES_NO,
      ),
    supportWho: () => (
      <View className="gap-1">
        {text('supportWho', 'Para quem?', {
          placeholder: 'Minha mãe',
          maxLength: 80,
        })}
        <Notice />
      </View>
    ),
    supportMonthlyCents: () =>
      text('supportMonthly', 'Quanto por mês?', {
        keyboardType: 'decimal-pad',
      }),
    supportPayment: () => (
      <View className="gap-2">
        {choice(
          'supportPayment',
          'Como você paga?',
          options(SUPPORT_PAYMENTS, OPTION_LABEL.supportPayment),
        )}
        {watch('supportPayment') === 'BANK' ? (
          <Text className="font-label text-sm text-muted-foreground">
            Saindo pelo banco, você pode marcar como recorrente em Recorrentes,
            na web, e vincular a transação.
          </Text>
        ) : null}
      </View>
    ),
    mainGoal: () => (
      <View className="gap-1">
        {text(
          'mainGoal',
          'Se pudesse resolver um único objetivo financeiro hoje, qual seria?',
          {
            multiline: true,
            maxLength: 280,
          },
        )}
        <Notice />
      </View>
    ),
    mainGoalDeadline: () => (
      <Controller
        control={control}
        name="mainGoalDeadline"
        render={({ field }) => (
          <MonthField
            label="Prazo (mm/aaaa, opcional)"
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={errors.mainGoalDeadline?.message}
          />
        )}
      />
    ),
    adviceStyle: () => (
      <Controller
        control={control}
        name="adviceStyle"
        render={({ field }) => (
          <StyleCards value={field.value} onChange={field.onChange} />
        )}
      />
    ),
    worry: () => (
      <View className="gap-1">
        {text('worry', 'O que mais te preocupa com dinheiro hoje? (opcional)', {
          multiline: true,
          maxLength: 500,
        })}
        <Notice />
      </View>
    ),
  }

  return (
    <View className="gap-6">
      {step.questions.map((question) => (
        <View key={question}>{fields[question]()}</View>
      ))}
    </View>
  )
}
