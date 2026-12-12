import {
  formatBRL,
  formatShortMonth,
  monthAfter,
  monthsToTarget,
  projectedBalance,
} from '@myfinances/core'
import type { GoalDetail } from '@myfinances/core/http/goals'
import { useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

const MAX_PROJECTION_POINTS = 60
const compactBRL = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  style: 'currency',
  currency: 'BRL',
})

type Point = { month: string; savedCents: number }

/** Manual goals: running total of deposits by month. Linked goals: the monthly snapshots. */
function historyPoints({
  goal,
  contributions,
  snapshots,
}: GoalDetail): Point[] {
  if (goal.mode === 'LINKED') return snapshots
  const byMonth = new Map<string, number>()
  for (const c of contributions) {
    const month = c.date.slice(0, 7)
    byMonth.set(
      month,
      (byMonth.get(month) ?? 0) +
        (c.kind === 'DEPOSIT' ? c.amountCents : -c.amountCents),
    )
  }
  let running = 0
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, delta]) => {
      running += delta
      return { month, savedCents: running }
    })
}

function projectionPoints({ goal }: GoalDetail, currentMonth: string): Point[] {
  const months = Math.min(
    monthsToTarget(goal) ?? MAX_PROJECTION_POINTS,
    MAX_PROJECTION_POINTS,
  )
  return Array.from({ length: months + 1 }, (_, n) => ({
    month: monthAfter(currentMonth, n),
    savedCents: projectedBalance({ ...goal, months: n }),
  }))
}

export function GoalHistoryChart({
  detail,
  currentMonth,
}: {
  detail: GoalDetail
  currentMonth: string
}) {
  const [view, setView] = useState<'history' | 'projection'>('history')
  const points =
    view === 'history'
      ? historyPoints(detail)
      : projectionPoints(detail, currentMonth)
  const data = points.map((p) => ({ ...p, label: formatShortMonth(p.month) }))

  return (
    <Card role="region" aria-label="Evolução" className="gap-4 px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Evolução</h2>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant={view === 'history' ? 'default' : 'outline'}
            aria-pressed={view === 'history'}
            onClick={() => setView('history')}
          >
            Histórico
          </Button>
          <Button
            size="sm"
            variant={view === 'projection' ? 'default' : 'outline'}
            aria-pressed={view === 'projection'}
            onClick={() => setView('projection')}
          >
            Projeção
          </Button>
        </div>
      </div>
      {data.length < 2 ? (
        <p className="text-muted-foreground text-sm">
          {view === 'history'
            ? 'A curva aparece a partir do segundo mês com valores.'
            : 'Sem projeção: defina um aporte mensal ou um rendimento.'}
        </p>
      ) : (
        <div
          role="img"
          aria-label={`Evolução da meta: ${data.map((d) => `${d.label} ${formatBRL(d.savedCents)}`).join('; ')}`}
          className="h-56"
        >
          <ResponsiveContainer
            width="100%"
            height="100%"
            initialDimension={{ width: 600, height: 224 }}
          >
            <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              />
              <YAxis
                width={56}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                tickFormatter={(v) => compactBRL.format(Number(v) / 100)}
              />
              <Tooltip
                formatter={(value) => [formatBRL(Number(value)), 'Guardado']}
                contentStyle={{
                  background: 'var(--popover)',
                  color: 'var(--popover-foreground)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                }}
              />
              <Area
                dataKey="savedCents"
                stroke="var(--primary)"
                fill="var(--primary)"
                fillOpacity={0.15}
                strokeDasharray={view === 'projection' ? '5 4' : undefined}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
