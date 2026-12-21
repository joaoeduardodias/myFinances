import {
  getProfileAnswers,
  profileAnswersQueryKey,
  updateProfileAnswers,
} from '@myfinances/core/http/profile'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'

/** Convite ao onboarding até ele ser concluído ou dispensado ("Agora não"). */
export function OnboardingCard() {
  const queryClient = useQueryClient()
  const { data } = useQuery({
    queryKey: profileAnswersQueryKey,
    queryFn: getProfileAnswers,
  })
  const dismiss = useMutation({
    mutationFn: () => updateProfileAnswers({ dismiss: true }),
    onSuccess: (saved) =>
      queryClient.setQueryData(profileAnswersQueryKey, saved),
  })

  if (!data || data.completedAt || data.dismissedAt) return null
  return (
    <View
      accessibilityLabel="Conte sobre você (2 min)"
      className="gap-3 rounded-xl border border-primary/40 bg-primary/10 p-5"
    >
      <Text
        accessibilityRole="header"
        className="font-label-strong text-base text-foreground"
      >
        Conte sobre você (2 min)
      </Text>
      <Text className="font-label text-sm text-muted-foreground">
        4 perguntas rápidas sobre renda, família e prioridade ajustam sua
        reserva de emergência e as dicas do consultor.
      </Text>
      {dismiss.isError ? (
        <FormError message="Não foi possível salvar. Tente novamente." />
      ) : null}
      <SubmitButton
        label="Começar"
        onPress={() => router.push('/onboarding')}
      />
      <ActionButton
        label="Agora não"
        disabled={dismiss.isPending}
        onPress={() => dismiss.mutate()}
      />
    </View>
  )
}
