import {
  EMPTY_ONBOARDING_ANSWERS,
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRightIcon, Loader2Icon, SparklesIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { Diagnosis } from '@/components/onboarding/diagnosis'
import {
  ActivitiesFields,
  FamilyFields,
  IncomeFields,
  PriorityFields,
} from '@/components/onboarding/step-fields'
import { StepShell } from '@/components/onboarding/step-shell'
import { Button } from '@/components/ui/button'
import {
  getProfileAnswers,
  type ProfileAnswersResponse,
  type ProfileAnswersUpdate,
  profileAnswersQueryKey,
  queriesUsingProfile,
  updateProfileAnswers,
} from '@/http/profile'

const STEP_COUNT = ONBOARDING_STEPS.length
const SAVE_FAILED = 'Não foi possível salvar suas respostas. Tente de novo.'

/** `?etapa=3` opens the third step (Família); anything else, the first. */
function initialStep(param: string | null): number {
  const step = Number(param)
  return Number.isInteger(step) && step >= 1 && step <= STEP_COUNT
    ? step - 1
    : 0
}

/** "10350,00" for a saved R$ 10.350,00, so the field shows what was typed. */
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

export function OnboardingPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [stepIndex, setStepIndex] = useState(() =>
    initialStep(searchParams.get('etapa')),
  )
  const [answers, setAnswers] = useState(EMPTY_ONBOARDING_ANSWERS)
  const [income, setIncome] = useState('')
  const [incomeError, setIncomeError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [done, setDone] = useState<ProfileAnswersResponse | null>(null)

  const profile = useQuery({
    queryKey: profileAnswersQueryKey,
    queryFn: getProfileAnswers,
  })

  // Seeds the answers once: later refetches must not wipe what is being chosen.
  const seeded = useRef(false)
  const loaded = profile.data
  useEffect(() => {
    if (!loaded || seeded.current) return
    seeded.current = true
    setAnswers(loaded.answers)
    setIncome(incomeText(loaded.answers.monthlyIncomeCents))
  }, [loaded])

  const save = useMutation({
    mutationFn: (update: ProfileAnswersUpdate) => updateProfileAnswers(update),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileAnswersQueryKey, saved)
      for (const queryKey of queriesUsingProfile)
        void queryClient.invalidateQueries({ queryKey })
    },
  })

  if (profile.isPending) {
    return (
      <div className="flex justify-center p-10">
        <Loader2Icon className="size-6 animate-spin" aria-label="Carregando" />
      </div>
    )
  }
  if (profile.isError) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-3 p-6">
        <p role="alert">Não foi possível carregar suas respostas.</p>
        <Button onClick={() => void profile.refetch()}>Tentar novamente</Button>
      </div>
    )
  }

  if (done) {
    return (
      <Diagnosis
        profile={done}
        onConnect={() => navigate('/conexoes?conectar=1')}
        onLater={() => navigate('/')}
      />
    )
  }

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
      const saved = await save.mutateAsync(
        stepUpdate(stepIndex, answers, parsed.cents),
      )
      if (isLast) setDone(saved)
      else setStepIndex((i) => i + 1)
    } catch (error) {
      setSaveError(await getApiErrorMessage(error, SAVE_FAILED))
    }
  }

  function onBack() {
    if (stepIndex === 0) navigate('/')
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
          {saveError && (
            <p role="alert" className="text-destructive text-sm">
              {saveError}
            </p>
          )}
          {step.key === 'INCOME' && (
            <p className="text-muted-foreground text-xs">{GEMINI_NOTICE}</p>
          )}
          <Button
            size="lg"
            className="w-full"
            disabled={!isStepAnswered(step.key, answers) || save.isPending}
            onClick={() => void onContinue()}
          >
            {save.isPending && (
              <Loader2Icon className="animate-spin" aria-hidden />
            )}
            {isLast ? 'Ver meu diagnóstico' : 'Continuar'}
            {isLast ? (
              <SparklesIcon aria-hidden />
            ) : (
              <ArrowRightIcon aria-hidden />
            )}
          </Button>
        </>
      }
    >
      {step.key === 'INCOME' && (
        <IncomeFields
          text={income}
          error={incomeError}
          range={answers.incomeRange}
          onTextChange={onIncomeChange}
          onRangeChange={onRangeChange}
        />
      )}
      {step.key === 'ACTIVITIES' && (
        <ActivitiesFields
          activities={answers.activities}
          onToggle={(picked) =>
            change({ activities: toggleActivity(answers.activities, picked) })
          }
        />
      )}
      {step.key === 'FAMILY' && (
        <FamilyFields
          household={answers.household}
          dependents={answers.dependentsCount ?? 0}
          onHouseholdChange={(household) => change({ household })}
          onDependentsChange={(dependentsCount) => change({ dependentsCount })}
        />
      )}
      {step.key === 'PRIORITY' && (
        <PriorityFields
          priority={answers.mainPriority}
          onChange={(mainPriority) => change({ mainPriority })}
        />
      )}
    </StepShell>
  )
}
