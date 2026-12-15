import { formatBRL, formatDate, type IsoDate } from '@myfinances/core'
import { Banknote, CreditCard, Repeat } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/card'
import type { Dashboard } from '@/http/dashboard'

type TimelineItem = {
  key: string
  date: IsoDate
  description: string
  amountCents: number
  kind: 'BILL' | 'RECURRENCE' | 'INCOME'
}

const ICONS = { BILL: CreditCard, RECURRENCE: Repeat, INCOME: Banknote }
const KIND_LABEL = {
  BILL: 'Fatura',
  RECURRENCE: 'Recorrente',
  INCOME: 'Recebimento',
}

/** O "A pagar" até o próximo recebimento, em ordem de data, e o recebimento no fim. */
export function timelineItems(dashboard: Dashboard): TimelineItem[] {
  const items: TimelineItem[] = dashboard.payables.map((p) => ({
    key: `${p.kind}:${p.refId}:${p.dueDate}`,
    date: p.dueDate,
    description: p.description,
    amountCents: -p.amountCents,
    kind: p.kind,
  }))
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date))
  const income = dashboard.nextIncome
  if (income) {
    sorted.push({
      key: `INCOME:${income.recurrenceId}`,
      date: income.date,
      description: income.description,
      amountCents: income.amountCents,
      kind: 'INCOME',
    })
  }
  return sorted
}

export function DueTimeline({ dashboard }: { dashboard: Dashboard }) {
  const items = timelineItems(dashboard)
  return (
    <Card
      role="region"
      aria-labelledby="due-timeline-title"
      className="gap-0 py-0"
    >
      <header className="border-b px-6 py-4">
        <h2 id="due-timeline-title" className="font-semibold">
          Cronograma
        </h2>
        <p className="text-muted-foreground text-xs">
          {`Até ${formatDate(dashboard.windowEnd)}`}
        </p>
      </header>
      {items.length === 0 ? (
        <p className="text-muted-foreground px-6 py-4 text-sm">
          Nada a pagar até o próximo recebimento.
        </p>
      ) : (
        <ol className="divide-y">
          {items.map((item) => {
            const Icon = ICONS[item.kind]
            const late = item.kind !== 'INCOME' && item.date < dashboard.today
            return (
              <li key={item.key} className="flex items-center gap-3 px-6 py-3">
                <span className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-md">
                  <Icon className="text-muted-foreground size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {item.description}
                  </span>
                  <span
                    className={`text-xs ${late ? 'text-destructive' : 'text-muted-foreground'}`}
                  >
                    {`${formatDate(item.date).slice(0, 5)} · ${KIND_LABEL[item.kind]}`}
                  </span>
                </span>
                <span
                  className={`text-sm font-semibold tabular-nums ${item.amountCents < 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'}`}
                >
                  {formatBRL(item.amountCents)}
                </span>
              </li>
            )
          })}
        </ol>
      )}
      <footer className="flex items-center justify-between gap-4 border-t px-6 py-4">
        <div className="flex flex-col">
          <span className="text-muted-foreground text-xs">
            Quanto posso gastar
          </span>
          <span
            className={`text-lg font-semibold tabular-nums ${dashboard.availableCents < 0 ? 'text-destructive' : ''}`}
          >
            {formatBRL(dashboard.availableCents)}
          </span>
        </div>
        <Link to="/patrimonio" className="text-sm underline">
          Ver dívidas
        </Link>
      </footer>
    </Card>
  )
}
