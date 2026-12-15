import {
  formatBRL,
  marginText,
  type PlanningSummary as Summary,
} from '@myfinances/core'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/card'

function Figure({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'negative'
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd
        className={`text-xl font-semibold tabular-nums ${tone === 'negative' ? 'text-destructive' : ''}`}
      >
        {value}
      </dd>
    </div>
  )
}

/** Renda prevista, orçado e margem do mês, com o dia e o quanto dos tetos já foi gasto. */
export function PlanningSummary({
  summary,
  daysElapsed,
  daysInMonth,
}: {
  summary: Summary
  daysElapsed: number
  daysInMonth: number
}) {
  const { plannedIncomeCents, budgetedCents, marginCents, usedShare } = summary
  const usedPercent = usedShare === null ? null : Math.round(usedShare * 100)

  return (
    <Card
      role="region"
      aria-labelledby="planning-summary-title"
      className="gap-4 px-6"
    >
      <h2 id="planning-summary-title" className="font-semibold">
        Resumo do mês
      </h2>
      <dl className="grid gap-4 sm:grid-cols-3">
        {plannedIncomeCents === null ? (
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground text-xs">Renda prevista</dt>
            <dd className="text-sm">
              <Link to="/recorrentes" className="underline">
                Cadastre o salário em Recorrentes
              </Link>
            </dd>
          </div>
        ) : (
          <Figure
            label="Renda prevista"
            value={formatBRL(plannedIncomeCents)}
          />
        )}
        <Figure label="Orçado" value={formatBRL(budgetedCents)} />
        {marginCents !== null && (
          <Figure
            label="Margem livre"
            value={marginText(marginCents)}
            tone={marginCents < 0 ? 'negative' : undefined}
          />
        )}
      </dl>
      <div className="flex flex-col gap-2">
        <div className="text-muted-foreground flex justify-between text-xs">
          <span>{`Dia ${daysElapsed} de ${daysInMonth}`}</span>
          {usedPercent !== null && (
            <span>{`${usedPercent}% dos tetos gasto`}</span>
          )}
        </div>
        <div
          className="bg-muted relative h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Gasto nos tetos"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, usedPercent ?? 0)}
        >
          <div
            className={`h-full ${usedShare !== null && usedShare > 1 ? 'bg-destructive' : 'bg-primary'}`}
            style={{ width: `${Math.min(100, usedPercent ?? 0)}%` }}
          />
          {/* Marca de onde o gasto deveria estar pelo dia do mês. */}
          <div
            aria-hidden
            className="bg-foreground/60 absolute top-0 h-full w-0.5"
            style={{ left: `${(daysElapsed / daysInMonth) * 100}%` }}
          />
        </div>
      </div>
    </Card>
  )
}
