import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ConnectedAccounts } from '@/components/accounts-overview'
import { AdvisorCard } from '@/components/advisor-card'
import { GoalsCard } from '@/components/home/goals-card'
import { HomeHeader } from '@/components/home/home-header'
import { NetWorthCard } from '@/components/home/net-worth-card'
import { OnboardingCard } from '@/components/home/onboarding-card'
import { SpendCard } from '@/components/home/spend-card'
import { FlowChart, FlowSummary } from '@/components/monthly-flow'
import { PayablesOverview } from '@/components/payables-overview'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { type Dashboard, getDashboard, syncAll } from '@/http/dashboard'

const linkClass = 'font-medium underline underline-offset-4'

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="bg-muted text-muted-foreground flex items-start gap-3 rounded-lg border p-4 text-sm"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>{children}</p>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div
      className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-6"
      aria-busy="true"
    >
      <div className="flex flex-col gap-4 xl:gap-6">
        <Skeleton className="h-52" />
        <Skeleton className="h-64" />
        <Skeleton className="h-32" />
        <Skeleton className="h-[30rem]" />
      </div>
      <div className="flex flex-col gap-4 xl:gap-6">
        <Skeleton className="h-48" />
        <Skeleton className="h-64" />
        <Skeleton className="h-40" />
      </div>
    </div>
  )
}

// Phone: one column in the spec's order (the `order-*` classes). Wide screen: the two
// wrappers become columns and the order classes are dropped (each side keeps its source order).
function DashboardContent({ data }: { data: Dashboard }) {
  return (
    <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_400px] xl:items-start xl:gap-6">
      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-6">
        <div className="order-1 xl:order-none">
          <NetWorthCard data={data} />
        </div>
        <div className="order-3 xl:order-none">
          <AdvisorCard today={data.today} />
        </div>
        <div className="order-4 xl:order-none">
          <FlowSummary flow={data.flow} />
        </div>
        <div className="order-6 xl:order-none">
          <FlowChart flow={data.flow} />
        </div>
      </div>
      <aside className="contents xl:flex xl:flex-col xl:gap-6">
        <div className="order-2 xl:order-none">
          <ConnectedAccounts
            banks={data.banks}
            cards={data.cards}
            today={data.today}
          />
        </div>
        <div className="order-7 xl:order-none">
          <PayablesOverview
            payables={data.payables}
            totalCents={data.payableTotalCents}
            today={data.today}
            windowEnd={data.windowEnd}
          />
        </div>
        <div className="order-5 xl:order-none">
          <SpendCard data={data} />
        </div>
        <div className="order-8 xl:order-none empty:hidden">
          <GoalsCard />
        </div>
      </aside>
    </div>
  )
}

export function Home() {
  const queryClient = useQueryClient()
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: getDashboard,
  })

  const sync = useMutation({
    mutationFn: (force: boolean) => syncAll(force),
    onSuccess: () =>
      Promise.all(
        ['dashboard', 'connections', 'transactions', 'transaction-review'].map(
          (key) => queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
    // O resumo do consultor pode ter mudado com o que o sync trouxe.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['advisor'] }),
    onError: () =>
      toast.error('Não foi possível sincronizar agora. Tente novamente.'),
  })

  // Uma sincronização por montagem (o guard evita a duplicada do StrictMode).
  const started = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: roda uma vez; `sync` muda a cada render.
  useEffect(() => {
    if (started.current) return
    started.current = true
    sync.mutate(false)
  }, [])

  return (
    <div className="flex w-full flex-col gap-4 p-4 sm:p-6 lg:p-8">
      <HomeHeader syncing={sync.isPending} onSync={() => sync.mutate(true)} />

      {data?.noIncomeConfigured && (
        <Notice>
          Confirme seu salário em{' '}
          <Link to="/recorrentes" className={linkClass}>
            Recorrentes
          </Link>{' '}
          para a projeção ir até o próximo recebimento.
        </Notice>
      )}
      {data && data.cardsMissingCycle.length > 0 && (
        <Notice>
          Configure o ciclo de fatura em{' '}
          <Link to="/cartoes" className={linkClass}>
            Cartões
          </Link>
          : {data.cardsMissingCycle.map((c) => c.name).join(', ')}.
        </Notice>
      )}

      <OnboardingCard />
      {isPending && <DashboardSkeleton />}
      {isError && (
        <div className="flex flex-col items-start gap-3 rounded-lg border p-4">
          <p className="text-sm">Não foi possível carregar seus dados.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {data && <DashboardContent data={data} />}
    </div>
  )
}
