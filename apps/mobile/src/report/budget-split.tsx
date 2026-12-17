import { formatBRL, type SplitBandKey, splitBands } from '@myfinances/core'
import type { BudgetSplit as Split } from '@myfinances/core/http/reports'
import { Text, View } from 'react-native'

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
  // Gasto acima da entrada passa de 100%: a barra divide pelo total para não vazar.
  const scale = Math.max(
    1,
    bands.reduce((sum, band) => sum + (band.share ?? 0), 0),
  )
  return (
    <View
      accessibilityLabel="50/30/20"
      className="gap-3 rounded-xl border border-border bg-card p-5"
    >
      <Text
        accessibilityRole="header"
        className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
      >
        50/30/20
      </Text>
      {split.incomeCents <= 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Sem entradas neste mês
        </Text>
      ) : (
        <>
          <View className="h-3 flex-row overflow-hidden rounded-full bg-muted">
            {bands.map((band) => (
              <View
                key={band.key}
                className={BAND_COLOR[band.key]}
                style={{ width: `${((band.share ?? 0) / scale) * 100}%` }}
              />
            ))}
          </View>
          <View className="flex-row gap-3">
            {bands.map((band) => (
              <View key={band.key} className="flex-1 gap-0.5">
                <Text className="font-label text-xs text-muted-foreground">
                  {band.label}
                </Text>
                <Text
                  className={`font-label-strong text-lg ${band.withinTarget === false ? 'text-destructive' : 'text-foreground'}`}
                >
                  {percent.format(band.share ?? 0)}
                </Text>
                <Text className="font-label text-xs text-muted-foreground">
                  {band.target}
                </Text>
              </View>
            ))}
          </View>
          {split.unclassifiedCents > 0 ? (
            <Text className="font-label text-xs text-muted-foreground">
              {`Sem classificação: ${formatBRL(split.unclassifiedCents)}`}
            </Text>
          ) : null}
        </>
      )}
    </View>
  )
}
