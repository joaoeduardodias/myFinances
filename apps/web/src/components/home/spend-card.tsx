import { formatDate, monthProgress } from '@myfinances/core'

import { useHideValues } from '@/components/hide-values'
import { Card } from '@/components/ui/card'
import type { Dashboard } from '@/http/dashboard'

/** "Quanto posso gastar", with the month progress bar and the per-day line. */
export function SpendCard({ data }: { data: Dashboard }) {
  const { money } = useHideValues()
  const { nextIncome, windowEnd } = data
  const { day, daysInMonth } = monthProgress(data.today)
  const perDayTarget = nextIncome
    ? `${nextIncome.description} (${formatDate(nextIncome.date)})`
    : `o fim do mês (${formatDate(windowEnd)})`

  return (
    <Card
      role="region"
      aria-labelledby="spend-title"
      className="gap-4 px-6 py-5"
    >
      <h2
        id="spend-title"
        className="text-muted-foreground text-xs font-medium"
      >
        Quanto posso gastar
      </h2>
      <p
        className={`text-4xl font-semibold tabular-nums ${
          data.availableCents < 0 ? 'text-destructive' : ''
        }`}
      >
        {money(data.availableCents)}
      </p>
      <p className="text-muted-foreground tabular-nums">
        {`${money(data.perDayCents)}/dia até ${perDayTarget}`}
      </p>
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-xs">
          {`Dias decorridos: ${day}/${daysInMonth}`}
        </p>
        <div
          role="progressbar"
          aria-label="Dias decorridos do mês"
          aria-valuemin={0}
          aria-valuemax={daysInMonth}
          aria-valuenow={day}
          className="bg-muted h-2 overflow-hidden rounded-full"
        >
          <div
            className="bg-primary h-full rounded-full"
            style={{ width: `${(day / daysInMonth) * 100}%` }}
          />
        </div>
      </div>
    </Card>
  )
}
