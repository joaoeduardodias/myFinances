import { formatBRL, type SplitBandKey, splitBands } from '@myfinances/core'
import { Card } from '@/components/ui/card'
import type { BudgetSplit as Split } from '@/http/reports'

const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 0,
})

const BAND_COLOR: Record<SplitBandKey, string> = {
  needs: 'bg-sky-500',
  wants: 'bg-amber-500',
  future: 'bg-emerald-500',
}

/** 50/30/20 sobre o que entrou no mês. */
export function BudgetSplit({ split }: { split: Split }) {
  const bands = splitBands(split)
  const total = bands.reduce((sum, band) => sum + (band.share ?? 0), 0)
  // Gasto acima da entrada passa de 100%: a barra divide pelo total para não vazar.
  const scale = Math.max(1, total)

  return (
    <Card role="region" aria-labelledby="split-title" className="gap-4 px-6">
      <h2 id="split-title" className="font-semibold">
        50/30/20
      </h2>
      {split.incomeCents <= 0 ? (
        <p className="text-muted-foreground text-sm">Sem entradas neste mês</p>
      ) : (
        <>
          <div
            className="bg-muted flex h-3 overflow-hidden rounded-full"
            aria-hidden
          >
            {bands.map((band) => (
              <div
                key={band.key}
                className={BAND_COLOR[band.key]}
                style={{ width: `${((band.share ?? 0) / scale) * 100}%` }}
              />
            ))}
          </div>
          <ul className="grid gap-3 sm:grid-cols-3">
            {bands.map((band) => (
              <li key={band.key} className="flex flex-col gap-0.5">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span
                    className={`size-2 rounded-full ${BAND_COLOR[band.key]}`}
                    aria-hidden
                  />
                  {band.label}
                </span>
                <span
                  className={`text-xl font-semibold tabular-nums ${band.withinTarget === false ? 'text-destructive' : ''}`}
                >
                  {percent.format(band.share ?? 0)}
                </span>
                <span className="text-muted-foreground text-xs">
                  {band.target}
                </span>
              </li>
            ))}
          </ul>
          {split.unclassifiedCents > 0 && (
            <p className="text-muted-foreground text-xs">
              {`Sem classificação: ${formatBRL(split.unclassifiedCents)}`}
            </p>
          )}
        </>
      )}
    </Card>
  )
}
