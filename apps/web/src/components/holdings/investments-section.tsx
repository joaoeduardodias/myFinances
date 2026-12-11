import { formatBRL, formatDate, investmentsSummary } from '@myfinances/core'
import { useQuery } from '@tanstack/react-query'
import { PiggyBank } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { type Investment, listInvestments } from '@/http/holdings'

function investmentDetails(investment: Investment): string | null {
  const parts = [
    investment.rateLabel,
    investment.dueDate ? `vence em ${formatDate(investment.dueDate)}` : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function InvestmentsSection() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['investments'],
    queryFn: listInvestments,
  })

  return (
    <Card role="region" aria-label="Investimentos" className="gap-4 px-6 py-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <PiggyBank className="text-primary size-4" aria-hidden />
          Investimentos
        </h2>
        {data && data.length > 0 && (
          <p className="text-lg font-semibold tabular-nums">
            {formatBRL(investmentsSummary(data).balanceCents)}
          </p>
        )}
      </div>

      {isPending && <Skeleton className="h-16" aria-busy="true" />}
      {isError && (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm">Não foi possível carregar os investimentos.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {data?.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Nenhum investimento chegou pela Pluggy.
        </p>
      )}
      {data && data.length > 0 && (
        <ul className="divide-y">
          {data.map((investment) => {
            const origin = [investment.institution, investment.issuer]
              .filter(Boolean)
              .join(' · ')
            const details = investmentDetails(investment)
            return (
              <li
                key={investment.id}
                aria-label={investment.name}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {investment.name}
                  </p>
                  {origin && (
                    <p className="text-muted-foreground truncate text-xs">
                      {origin}
                    </p>
                  )}
                  {details && (
                    <p className="text-muted-foreground text-xs">{details}</p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold tabular-nums">
                    {formatBRL(investment.balanceCents)}
                  </p>
                  {investment.investedCents !== null && (
                    <p className="text-muted-foreground text-xs tabular-nums">
                      {`aplicado ${formatBRL(investment.investedCents)}`}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
