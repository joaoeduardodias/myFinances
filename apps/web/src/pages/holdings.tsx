import { useQuery } from '@tanstack/react-query'

import { DebtList, DebtsSummary } from '@/components/holdings/debts-section'
import { InvestmentsSection } from '@/components/holdings/investments-section'
import { PayoffSimulator } from '@/components/holdings/payoff-simulator'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { listDebts } from '@/http/holdings'

export function HoldingsPage() {
  const debts = useQuery({ queryKey: ['debts'], queryFn: listDebts })

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Patrimônio e dívidas</h1>
        <p className="text-muted-foreground text-sm">
          Investimentos e contratos que chegam pela Pluggy, mais os empréstimos
          lançados à mão.
        </p>
      </div>

      <InvestmentsSection />

      {debts.isPending && <Skeleton className="h-32" aria-busy="true" />}
      {debts.isError && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-lg border p-4"
        >
          <p className="text-sm">Não foi possível carregar as dívidas.</p>
          <Button variant="outline" size="sm" onClick={() => debts.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {debts.data?.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Nenhuma dívida: sem contratos na Pluggy nem empréstimos lançados à
          mão.
        </p>
      )}
      {debts.data && debts.data.length > 0 && (
        <>
          <DebtsSummary debts={debts.data} />
          <PayoffSimulator debts={debts.data} />
          <DebtList debts={debts.data} />
        </>
      )}
    </div>
  )
}
