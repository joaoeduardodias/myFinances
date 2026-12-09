import { formatDayLabel, type IsoDate } from '@myfinances/core'
import { Trash2 } from 'lucide-react'

import { useHideValues } from '@/components/hide-values'
import { Button } from '@/components/ui/button'
import type { Transaction } from '@/http/transactions'

import { CategoryIcon } from './category-icon'
import { TransactionBadges } from './transaction-badges'
import { amountClass, transferRoute } from './transaction-display'

interface StatementDayListProps {
  transactions: Transaction[]
  days: { date: IsoDate; netCents: number }[]
  today: IsoDate
  onDelete: (transaction: Transaction) => void
  onOpen: (transaction: Transaction) => void
}

function groupByDay(transactions: Transaction[]) {
  const groups = new Map<IsoDate, Transaction[]>()
  for (const t of transactions) {
    groups.set(t.date, [...(groups.get(t.date) ?? []), t])
  }
  return [...groups]
}

export function StatementDayList({
  transactions,
  days,
  today,
  onDelete,
  onOpen,
}: StatementDayListProps) {
  const { money } = useHideValues()
  const netByDay = new Map(days.map((day) => [day.date, day.netCents]))

  return (
    <div className="flex flex-col gap-4">
      {groupByDay(transactions).map(([date, items]) => {
        const label = formatDayLabel(date, today)
        const net = netByDay.get(date)
        return (
          <section key={date} aria-label={label} className="flex flex-col">
            <header className="flex items-baseline justify-between px-1 pb-1">
              <h3 className="text-muted-foreground text-sm font-medium">
                {label}
              </h3>
              {net !== undefined && (
                <span className="text-muted-foreground text-xs tabular-nums">
                  {money(net)}
                </span>
              )}
            </header>
            <ul className="divide-y rounded-lg border">
              {items.map((t) => (
                <li key={t.id} className="flex items-center gap-1 pr-2">
                  <button
                    type="button"
                    aria-label={`Detalhes: ${t.description}`}
                    onClick={() => onOpen(t)}
                    className="focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 rounded-lg p-3 text-left focus-visible:ring-[3px] focus-visible:outline-none"
                  >
                    <span className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-full">
                      <CategoryIcon category={t.category} />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm">
                        {t.isTransfer
                          ? 'Transferência entre contas'
                          : t.description}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {t.isTransfer ? transferRoute(t) : t.account.name}
                        {!t.isTransfer && t.category && ` · ${t.category}`}
                      </span>
                      <div className="flex flex-wrap gap-1 empty:hidden">
                        <TransactionBadges transaction={t} showOrigin />
                      </div>
                    </div>
                    <span className={`text-sm tabular-nums ${amountClass(t)}`}>
                      {money(t.amountCents)}
                    </span>
                  </button>
                  {t.source === 'MANUAL' && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Excluir: ${t.description}`}
                      onClick={() => onDelete(t)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
