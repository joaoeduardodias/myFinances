import { zodResolver } from '@hookform/resolvers/zod'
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
import {
  getProfileAnswers,
  type ProfileAnswersResponse,
  type ProfileAnswersUpdate,
  profileAnswersQueryKey,
  queriesUsingProfile,
  updateProfileAnswers,
} from '@myfinances/core/http/profile'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'

import { Diagnosis } from './diagnosis'
import { OnboardingStepFields } from './onboarding-step'

const STEP_COUNT = 5
const SAVE_FAILED = 'Não foi possível salvar suas respostas. Tente de novo.'

/** `?step=2` opens the second step (Família); anything else, the first. */
function initialStep(param: string | string[] | undefined): number {
  const step = Number(Array.isArray(param) ? param[0] : param)
  return Number.isInteger(step) && step >= 1 && step <= STEP_COUNT
    ? step - 1
    : 0
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-background"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-5 px-6 py-12"
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

export function OnboardingScreen() {
  const profile = useQuery({
    queryKey: profileAnswersQueryKey,
    queryFn: getProfileAnswers,
  })

  if (profile.isPending) {
    return (
      <Shell>
        <ActivityIndicator accessibilityLabel="Carregando" />
      </Shell>
    )
  }
  if (profile.isError) {
    return (
      <Shell>
        <FormError message="Não foi possível carregar suas respostas." />
        <SubmitButton
          label="Tentar novamente"
          onPress={() => void profile.refetch()}
        />
      </Shell>
    )
  }
  return <OnboardingFlow saved={profile.data} />
}

/** Mounted once the answers are loaded, so the form starts from them. */
function OnboardingFlow({ saved }: { saved: ProfileAnswersResponse }) {
  const params = useLocalSearchParams<{ step?: string }>()
  const queryClient = useQueryClient()
  const [stepIndex, setStepIndex] = useState(() => initialStep(params.step))
  const [done, setDone] = useState<ProfileAnswersResponse | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [initialForm] = useState(() => toProfileForm(saved.answers))

  const { watch, trigger, getValues, control, formState } =
    useForm<ProfileForm>({
      resolver: zodResolver(profileFormSchema),
      defaultValues: initialForm,
    })

  const save = useMutation({
    mutationFn: (update: ProfileAnswersUpdate) => updateProfileAnswers(update),
    onSuccess: (next) => {
      queryClient.setQueryData(profileAnswersQueryKey, next)
      for (const queryKey of queriesUsingProfile)
        void queryClient.invalidateQueries({ queryKey })
    },
  })

  if (done) {
    return (
      <Shell>
        <Diagnosis profile={done} />
      </Shell>
    )
  }

  const step = onboardingSteps(toProfileAnswers(watch()))[stepIndex]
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

  return (
    <Shell>
      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Text className="font-label-strong text-sm uppercase text-primary">
            {`Etapa ${stepIndex + 1} de ${STEP_COUNT}`}
          </Text>
          <Text className="font-label text-sm text-muted-foreground">
            {step.title}
          </Text>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Progresso das perguntas"
          accessibilityValue={{ min: 1, max: STEP_COUNT, now: stepIndex + 1 }}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <View
            className="h-full rounded-full bg-primary"
            style={{ width: `${((stepIndex + 1) / STEP_COUNT) * 100}%` }}
          />
        </View>
      </View>

      <View className="gap-1 rounded-xl bg-muted p-4">
        <Text className="font-label-strong text-sm text-primary">
          Consultor FINORA
        </Text>
        <Text
          accessibilityRole="header"
          className="font-display text-lg text-foreground"
        >
          {step.prompt}
        </Text>
      </View>

      <OnboardingStepFields
        step={step}
        control={control}
        watch={watch}
        errors={formState.errors}
      />

      {saveError ? <FormError message={saveError} /> : null}
      <View className="gap-2">
        <SubmitButton
          label={isLast ? 'Concluir' : 'Continuar'}
          loading={save.isPending}
          onPress={() => void onContinue()}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pular por enquanto"
          accessibilityState={{ disabled: save.isPending }}
          disabled={save.isPending}
          onPress={() => void onSkip()}
          className="min-h-11 items-center justify-center"
        >
          <Text className="font-label-strong text-sm text-muted-foreground">
            Pular por enquanto
          </Text>
        </Pressable>
      </View>
    </Shell>
  )
}
