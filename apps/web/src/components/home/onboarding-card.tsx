import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SparklesIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import {
  getProfileAnswers,
  profileAnswersQueryKey,
  updateProfileAnswers,
} from '@/http/profile'

/** Convite ao onboarding até ele ser concluído ou dispensado ("Agora não"). */
export function OnboardingCard() {
  const queryClient = useQueryClient()
  const [error, setError] = useState(false)
  const { data } = useQuery({
    queryKey: profileAnswersQueryKey,
    queryFn: getProfileAnswers,
  })
  const dismiss = useMutation({
    mutationFn: () => updateProfileAnswers({ dismiss: true }),
    onSuccess: (saved) =>
      queryClient.setQueryData(profileAnswersQueryKey, saved),
    onError: () => setError(true),
  })

  if (!data || data.completedAt || data.dismissedAt) return null
  return (
    <section
      aria-labelledby="onboarding-card-title"
      className="bg-primary/10 flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center"
    >
      <SparklesIcon className="text-primary size-5 shrink-0" aria-hidden />
      <div className="flex-1">
        <h2 id="onboarding-card-title" className="font-semibold">
          Conte sobre você (2 min)
        </h2>
        <p className="text-muted-foreground text-sm">
          4 perguntas rápidas sobre renda, família e prioridade ajustam sua
          reserva de emergência e as dicas do consultor.
        </p>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            Não foi possível salvar. Tente novamente.
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          variant="ghost"
          disabled={dismiss.isPending}
          onClick={() => dismiss.mutate()}
        >
          Agora não
        </Button>
        <Button asChild>
          <Link to="/boas-vindas">Começar</Link>
        </Button>
      </div>
    </section>
  )
}
