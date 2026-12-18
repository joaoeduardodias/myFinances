import {
  formatBRL,
  GEMINI_NOTICE,
  getApiErrorMessage,
  type IncomeRange,
  incomeRangeFor,
  isStepAnswered,
  ONBOARDING_STEPS,
  type OnboardingAnswers,
  parseIncomeInput,
  toggleActivity,
} from '@myfinances/core'
import {
  getProfileAnswers,
  type ProfileAnswersResponse,
  type ProfileAnswersUpdate,
  profileAnswersQueryKey,
  queriesUsingProfile,
  updateProfileAnswers,
} from '@myfinances/core/http/profile'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'

import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'

import { Diagnosis } from './diagnosis'
import {
  ActivitiesFields,
  FamilyFields,
  IncomeFields,
  PriorityFields,
} from './step-fields'
import { StepShell } from './step-shell'

const STEP_COUNT = ONBOARDING_STEPS.length
const SAVE_FAILED = 'Não foi possível salvar suas respostas. Tente de novo.'

/** `?step=3` opens the third step (Família); anything else, the first. */
function initialStep(param: string | string[] | undefined): number {
  const step = Number(Array.isArray(param) ? param[0] : param)
  return Number.isInteger(step) && step >= 1 && step <= STEP_COUNT
    ? step - 1
    : 0
}

/** "10.350,00" for a saved R$ 10.350,00, so the field shows what was typed. */
function incomeText(cents: number | null): string {
  return cents === null ? '' : formatBRL(cents).replace(/^R\$\s*/, '')
}

function stepUpdate(
  index: number,
  answers: OnboardingAnswers,
  incomeCents: number | null,
): ProfileAnswersUpdate {
  switch (ONBOARDING_STEPS[index].key) {
    case 'INCOME':
      return {
        monthlyIncomeCents: incomeCents,
        incomeRange: answers.incomeRange,
      }
    case 'ACTIVITIES':
      return { activities: answers.activities }
    case 'FAMILY':
      return {
        household: answers.household,
        dependentsCount: answers.dependentsCount ?? 0,
      }
    case 'PRIORITY':
      return { mainPriority: answers.mainPriority, complete: true }
  }
}

export function OnboardingScreen() {
  const profile = useQuery({
    queryKey: profileAnswersQueryKey,
    queryFn: getProfileAnswers,
  })

  if (profile.isPending) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator accessibilityLabel="Carregando" />
      </View>
    )
  }
  if (profile.isError) {
    return (
      <View className="flex-1 justify-center gap-4 bg-background px-6">
        <FormError message="Não foi possível carregar suas respostas." />
        <SubmitButton
          label="Tentar novamente"
          onPress={() => void profile.refetch()}
        />
      </View>
    )
  }
  return <OnboardingFlow saved={profile.data} />
}

/** Mounted once the answers are loaded, so the steps start from them. */
function OnboardingFlow({ saved }: { saved: ProfileAnswersResponse }) {
  const params = useLocalSearchParams<{ step?: string }>()
  const queryClient = useQueryClient()
  const [stepIndex, setStepIndex] = useState(() => initialStep(params.step))
  const [answers, setAnswers] = useState(saved.answers)
  const [income, setIncome] = useState(() =>
    incomeText(saved.answers.monthlyIncomeCents),
  )
  const [incomeError, setIncomeError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [done, setDone] = useState<ProfileAnswersResponse | null>(null)

  const save = useMutation({
    mutationFn: (update: ProfileAnswersUpdate) => updateProfileAnswers(update),
    onSuccess: (next) => {
      queryClient.setQueryData(profileAnswersQueryKey, next)
      for (const queryKey of queriesUsingProfile)
        void queryClient.invalidateQueries({ queryKey })
    },
  })

  if (done) return <Diagnosis profile={done} />

  const step = ONBOARDING_STEPS[stepIndex]
  const isLast = stepIndex === STEP_COUNT - 1
  const change = (patch: Partial<OnboardingAnswers>) =>
    setAnswers((current) => ({ ...current, ...patch }))

  function onIncomeChange(text: string) {
    setIncome(text)
    setIncomeError(null)
    const { cents } = parseIncomeInput(text)
    if (cents !== null) change({ incomeRange: incomeRangeFor(cents) })
  }

  function onRangeChange(incomeRange: IncomeRange) {
    // A range that contradicts the typed amount wins: the amount goes, so the
    // saved income never disagrees with its range.
    const { cents } = parseIncomeInput(income)
    if (cents !== null && incomeRangeFor(cents) !== incomeRange) {
      setIncome('')
      setIncomeError(null)
    }
    change({ incomeRange })
  }

  async function onContinue() {
    const parsed = parseIncomeInput(income)
    if (step.key === 'INCOME' && parsed.error) {
      setIncomeError(parsed.error)
      return
    }
    setSaveError(null)
    try {
      const next = await save.mutateAsync(
        stepUpdate(stepIndex, answers, parsed.cents),
      )
      if (isLast) setDone(next)
      else setStepIndex((i) => i + 1)
    } catch (error) {
      setSaveError(await getApiErrorMessage(error, SAVE_FAILED))
    }
  }

  function onBack() {
    if (stepIndex === 0) router.replace('/')
    else setStepIndex((i) => i - 1)
  }

  return (
    <StepShell
      stepNumber={stepIndex + 1}
      stepCount={STEP_COUNT}
      title={step.title}
      onBack={onBack}
      footer={
        <>
          {saveError ? <FormError message={saveError} /> : null}
          {step.key === 'INCOME' ? (
            <Text className="font-label text-xs text-muted-foreground">
              {GEMINI_NOTICE}
            </Text>
          ) : null}
          <SubmitButton
            label={isLast ? 'Ver meu diagnóstico' : 'Continuar'}
            loading={save.isPending}
            disabled={!isStepAnswered(step.key, answers)}
            onPress={() => void onContinue()}
          />
        </>
      }
    >
      {step.key === 'INCOME' ? (
        <IncomeFields
          text={income}
          error={incomeError}
          range={answers.incomeRange}
          onTextChange={onIncomeChange}
          onRangeChange={onRangeChange}
        />
      ) : null}
      {step.key === 'ACTIVITIES' ? (
        <ActivitiesFields
          activities={answers.activities}
          onToggle={(picked) =>
            change({ activities: toggleActivity(answers.activities, picked) })
          }
        />
      ) : null}
      {step.key === 'FAMILY' ? (
        <FamilyFields
          household={answers.household}
          dependents={answers.dependentsCount ?? 0}
          onHouseholdChange={(household) => change({ household })}
          onDependentsChange={(dependentsCount) => change({ dependentsCount })}
        />
      ) : null}
      {step.key === 'PRIORITY' ? (
        <PriorityFields
          priority={answers.mainPriority}
          onChange={(mainPriority) => change({ mainPriority })}
        />
      ) : null}
    </StepShell>
  )
}
