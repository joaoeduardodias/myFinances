import {
  getApiErrorMessage,
  onboardingSteps,
  type ProfileForm,
  profileFormSchema,
  stepFormFields,
  toProfileAnswers,
  toProfileForm,
  toStepUpdate,
} from '@myfinances/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, SparklesIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'

import { Diagnosis } from '@/components/onboarding/diagnosis'
import { OnboardingStepFields } from '@/components/onboarding/onboarding-step'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  getProfileAnswers,
  type ProfileAnswersResponse,
  type ProfileAnswersUpdate,
  profileAnswersQueryKey,
  queriesUsingProfile,
  updateProfileAnswers,
} from '@/http/profile'
import { zodResolver } from '@/lib/zod-resolver'

const STEP_COUNT = 5
const SAVE_FAILED = 'Não foi possível salvar suas respostas. Tente de novo.'

/** `?etapa=2` opens the second step (Família); anything else, the first. */
function initialStep(param: string | null): number {
  const step = Number(param)
  return Number.isInteger(step) && step >= 1 && step <= STEP_COUNT
    ? step - 1
    : 0
}

export function OnboardingPage() {
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const [stepIndex, setStepIndex] = useState(() =>
    initialStep(searchParams.get('etapa')),
  )
  const [done, setDone] = useState<ProfileAnswersResponse | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const profile = useQuery({
    queryKey: profileAnswersQueryKey,
    queryFn: getProfileAnswers,
  })
  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileFormSchema),
  })
  const { reset, watch, trigger, getValues, control, register, formState } =
    form

  // Seeds the form once: later refetches must not wipe what is being typed.
  const seeded = useRef(false)
  const loaded = profile.data
  useEffect(() => {
    if (!loaded || seeded.current) return
    seeded.current = true
    reset(toProfileForm(loaded.answers))
  }, [loaded, reset])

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

  const values = watch()
  const steps = onboardingSteps(
    toProfileAnswers({ ...toProfileForm(profile.data.answers), ...values }),
  )
  const step = steps[stepIndex]
  const isLast = stepIndex === STEP_COUNT - 1

  async function persist(update: ProfileAnswersUpdate) {
    setSaveError(null)
    try {
      const saved = await save.mutateAsync(
        isLast ? { ...update, complete: true } : update,
      )
      if (isLast) setDone(saved)
      else setStepIndex((i) => i + 1)
    } catch (error) {
      setSaveError(await getApiErrorMessage(error, SAVE_FAILED))
    }
  }

  async function onContinue() {
    const current = getValues()
    if (!(await trigger(stepFormFields(current, step.key)))) return
    await persist(toStepUpdate(current, step.key))
  }

  async function onSkip() {
    if (isLast) await persist({})
    else setStepIndex((i) => i + 1)
  }

  if (done) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 sm:p-6">
        <Diagnosis profile={done} />
      </main>
    )
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-primary font-semibold uppercase">
            Etapa {stepIndex + 1} de {STEP_COUNT}
          </span>
          <span className="text-muted-foreground">{step.title}</span>
        </div>
        <div
          className="bg-muted h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Progresso das perguntas"
          aria-valuemin={1}
          aria-valuemax={STEP_COUNT}
          aria-valuenow={stepIndex + 1}
        >
          <div
            className="bg-primary h-full rounded-full transition-all"
            style={{ width: `${((stepIndex + 1) / STEP_COUNT) * 100}%` }}
          />
        </div>
      </div>

      <div className="flex items-start gap-3">
        <span className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-full">
          <SparklesIcon className="size-5" aria-hidden />
        </span>
        <div className="bg-muted rounded-xl p-4">
          <p className="text-primary text-sm font-semibold">Consultor FINORA</p>
          <h1 className="text-lg">{step.prompt}</h1>
        </div>
      </div>

      <Card>
        <CardContent>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              void onContinue()
            }}
            className="flex flex-col gap-6"
          >
            <OnboardingStepFields
              step={step}
              control={control}
              register={register}
              watch={watch}
              errors={formState.errors}
            />
            {saveError && (
              <p role="alert" className="text-destructive text-sm">
                {saveError}
              </p>
            )}
            <div className="flex flex-col gap-2">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && (
                  <Loader2Icon className="animate-spin" aria-hidden />
                )}
                {isLast ? 'Concluir' : 'Continuar'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => void onSkip()}
              >
                Pular por enquanto
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
