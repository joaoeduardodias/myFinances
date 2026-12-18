import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useRef } from 'react'
import { AdviceStyleChoice } from '@/components/advisor/advice-style-choice'
import { ProfileChips } from '@/components/advisor/profile-chips'
import {
  PurchaseSimulator,
  SIMULATIONS_KEY,
} from '@/components/advisor/purchase-simulator'
import { SimulationCard } from '@/components/advisor/simulation-card'
import { AdvisorChat } from '@/components/advisor-chat'
import { AdvisorGoals } from '@/components/advisor-goals'
import { Button } from '@/components/ui/button'
import {
  type Advisor,
  clearAdvisorChat,
  getAdvisor,
  getAdvisorSuggestions,
  listSimulations,
} from '@/http/advisor'

export function AdvisorPage() {
  const purchaseInput = useRef<HTMLInputElement>(null)
  const { data, isError } = useQuery({
    queryKey: ['advisor'],
    queryFn: getAdvisor,
  })
  const simulations = useQuery({
    queryKey: SIMULATIONS_KEY,
    queryFn: listSimulations,
  })
  const suggestions = useQuery({
    queryKey: ['advisor-suggestions'],
    queryFn: getAdvisorSuggestions,
  })
  const queryClient = useQueryClient()
  const clear = useMutation({
    mutationFn: () => clearAdvisorChat(),
    onSuccess: () =>
      queryClient.setQueryData<Advisor>(['advisor'], (old) =>
        old ? { ...old, messages: [] } : old,
      ),
  })

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4">
      <header className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Consultor</h1>
        {data && <ProfileChips profile={data.profile} />}
        <Button
          variant="secondary"
          size="sm"
          className="self-start rounded-full"
          onClick={() => purchaseInput.current?.focus()}
        >
          Posso comprar…?
        </Button>
      </header>

      {data && <AdviceStyleChoice saved={data.profile.adviceStyle} />}

      <PurchaseSimulator ref={purchaseInput} />

      {(simulations.data?.simulations ?? []).length > 0 && (
        <section aria-label="Simulações" className="flex flex-col gap-4">
          {simulations.data?.simulations.map((simulation) => (
            <SimulationCard key={simulation.id} simulation={simulation} />
          ))}
        </section>
      )}
      {simulations.isError && (
        <p role="status" className="text-muted-foreground">
          Não foi possível carregar as simulações.
        </p>
      )}

      {data ? (
        <section aria-label="Conversa" className="flex flex-col gap-4">
          <AdvisorGoals goals={data.goals} />
          {data.messages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground self-end"
              disabled={clear.isPending}
              onClick={() => clear.mutate()}
            >
              <RotateCcw aria-hidden />
              Nova conversa
            </Button>
          )}
          <AdvisorChat
            data={data}
            suggestions={suggestions.data?.suggestions ?? []}
          />
        </section>
      ) : (
        <p role="status" className="text-muted-foreground">
          {isError ? 'Não foi possível carregar o consultor.' : 'Carregando...'}
        </p>
      )}
    </div>
  )
}
