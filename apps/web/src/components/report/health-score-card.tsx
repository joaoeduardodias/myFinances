import {
  missingText,
  partTargetText,
  SCORE_PART_TEXT,
  scoreLabel,
} from '@myfinances/core'
import { Card } from '@/components/ui/card'
import type { MonthReport, ScorePart } from '@/http/reports'

const points = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

const LABEL_TONE = {
  Boa: 'text-income',
  Atenção: 'text-amber-600 dark:text-amber-400',
  Frágil: 'text-destructive',
} as const

const RING_RADIUS = 42
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

function ScoreRing({ total }: { total: number }) {
  return (
    <svg viewBox="0 0 100 100" className="size-28 -rotate-90" aria-hidden>
      <circle
        cx="50"
        cy="50"
        r={RING_RADIUS}
        className="stroke-muted"
        strokeWidth="10"
        fill="none"
      />
      <circle
        cx="50"
        cy="50"
        r={RING_RADIUS}
        className="stroke-primary"
        strokeWidth="10"
        fill="none"
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - total / 100)}
      />
    </svg>
  )
}

function PartRow({
  part,
  reserveTargetMonths,
}: {
  part: ScorePart
  reserveTargetMonths: number
}) {
  const text = SCORE_PART_TEXT[part.key]
  return (
    <li className="flex flex-col gap-0.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-medium">
          {text.title}
          {part.asOfToday && (
            <span className="bg-muted text-muted-foreground rounded px-1.5 text-xs">
              hoje
            </span>
          )}
        </span>
        {part.points !== null && (
          <span className="text-sm tabular-nums">{`${points.format(part.points)} de 25`}</span>
        )}
      </div>
      <span className="text-muted-foreground text-xs">
        {part.missing
          ? missingText(part.missing)
          : partTargetText(part.key, reserveTargetMonths)}
      </span>
    </li>
  )
}

/** Nota de 0 a 100 pelas quatro partes; dívidas e reserva usam os números de hoje. */
export function HealthScoreCard({ report }: { report: MonthReport }) {
  const { total, parts } = report.score
  return (
    <Card
      role="region"
      aria-labelledby="health-score-title"
      className="gap-4 px-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="health-score-title" className="font-semibold">
          Nota de saúde
        </h2>
        {report.partial && (
          <p className="text-muted-foreground text-xs">
            O mês ainda não fechou
          </p>
        )}
      </div>
      {total === null ? (
        <p className="text-muted-foreground text-sm">
          Sem dados para a nota deste mês
        </p>
      ) : (
        <div className="flex items-center gap-4">
          <div className="relative">
            <ScoreRing total={total} />
            <span className="absolute inset-0 flex items-center justify-center text-3xl font-semibold tabular-nums">
              {total}
            </span>
          </div>
          <span
            className={`text-lg font-semibold ${LABEL_TONE[scoreLabel(total)]}`}
          >
            {scoreLabel(total)}
          </span>
        </div>
      )}
      <ul className="divide-y">
        {parts.map((part) => (
          <PartRow
            key={part.key}
            part={part}
            reserveTargetMonths={report.reserveTargetMonths}
          />
        ))}
      </ul>
    </Card>
  )
}
