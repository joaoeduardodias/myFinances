import { CreditCard, Landmark } from 'lucide-react'

import { useHideValues } from '@/components/hide-values'
import { Card } from '@/components/ui/card'
import type { Dashboard } from '@/http/dashboard'

const label =
  'text-muted-foreground flex items-center gap-2 text-xs font-medium'

/** Month result as in the flow: credits - debits - card purchases of the current month. */
export function monthResultCents(flow: Dashboard['flow']): number {
  const current = flow.at(-1)
  return current
    ? current.creditCents - current.debitCents - current.cardCents
    : 0
}

export function NetWorthCard({ data }: { data: Dashboard }) {
  const { hidden, money } = useHideValues()
  const result = monthResultCents(data.flow)
  const sign = hidden || result < 0 ? '' : '+'
  const { limitCents, limitUsedCents } = data.cards
  const limitShare =
    limitCents && limitCents > 0
      ? Math.round(Math.min(Math.max(limitUsedCents / limitCents, 0), 1) * 100)
      : null
  const bankNames = data.banks.groups.map((group) => group.name).join(', ')

  return (
    <Card
      role="region"
      aria-labelledby="net-worth-title"
      className="gap-4 px-6 py-5"
    >
      <h2 id="net-worth-title" className={label}>
        Seu patrimônio
      </h2>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-4xl font-semibold tabular-nums">
          {money(data.netWorthCents)}
        </p>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
            result < 0
              ? 'bg-destructive/10 text-destructive'
              : 'bg-income/10 text-income'
          }`}
        >
          {`${sign}${money(result)} este mês`}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="bg-muted/40 flex flex-col gap-1 rounded-lg px-4 py-3">
          <p className={label}>
            <Landmark className="size-3.5" aria-hidden />
            Saldo em contas
          </p>
          <p className="text-lg font-semibold tabular-nums">
            {money(data.banks.totalCents)}
          </p>
          {bankNames && (
            <p className="text-muted-foreground truncate text-xs">
              {bankNames}
            </p>
          )}
        </div>
        <div className="bg-muted/40 flex flex-col gap-1 rounded-lg px-4 py-3">
          <p className={label}>
            <CreditCard className="size-3.5" aria-hidden />
            Cartões
          </p>
          <p className="text-lg font-semibold tabular-nums">
            {money(data.cards.totalCents)}
          </p>
          {limitShare !== null && (
            <p className="text-muted-foreground text-xs">{`${limitShare}% do limite usado`}</p>
          )}
        </div>
      </div>
    </Card>
  )
}
