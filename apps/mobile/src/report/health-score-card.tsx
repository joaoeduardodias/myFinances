import {
  missingText,
  partTargetText,
  SCORE_PART_TEXT,
  scoreLabel,
} from '@myfinances/core'
import type { MonthReport } from '@myfinances/core/http/reports'
import { Text, View } from 'react-native'

const points = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

const LABEL_TONE = {
  Boa: 'text-income',
  Atenção: 'text-amber-600 dark:text-amber-400',
  Frágil: 'text-destructive',
} as const

/** Nota de 0 a 100 e as quatro partes; dívidas e reserva usam os números de hoje. */
export function HealthScoreCard({ report }: { report: MonthReport }) {
  const { total, parts } = report.score
  return (
    <View
      accessibilityLabel="Nota de saúde"
      className="gap-3 rounded-xl border border-border bg-card p-5"
    >
      <View className="gap-0.5">
        <Text
          accessibilityRole="header"
          className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
        >
          Nota de saúde
        </Text>
        {report.partial ? (
          <Text className="font-label text-xs text-muted-foreground">
            O mês ainda não fechou
          </Text>
        ) : null}
      </View>
      {total === null ? (
        <Text className="font-label text-sm text-muted-foreground">
          Sem dados para a nota deste mês
        </Text>
      ) : (
        <View className="gap-2">
          <View className="flex-row items-baseline gap-3">
            <Text className="font-display text-4xl text-foreground">
              {String(total)}
            </Text>
            <Text
              className={`font-label-strong text-lg ${LABEL_TONE[scoreLabel(total)]}`}
            >
              {scoreLabel(total)}
            </Text>
          </View>
          <View className="h-2 overflow-hidden rounded-full bg-muted">
            <View
              className="h-full bg-primary"
              style={{ width: `${total}%` }}
            />
          </View>
        </View>
      )}
      {parts.map((part) => {
        const text = SCORE_PART_TEXT[part.key]
        return (
          <View key={part.key} className="gap-0.5 border-t border-border pt-2">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2">
                <Text className="font-label-strong text-sm text-foreground">
                  {text.title}
                </Text>
                {part.asOfToday ? (
                  <View className="rounded bg-muted px-1.5">
                    <Text className="font-label text-xs text-muted-foreground">
                      hoje
                    </Text>
                  </View>
                ) : null}
              </View>
              {part.points !== null ? (
                <Text className="font-label text-sm text-foreground">{`${points.format(part.points)} de 25`}</Text>
              ) : null}
            </View>
            <Text className="font-label text-xs text-muted-foreground">
              {part.missing
                ? missingText(part.missing)
                : partTargetText(part.key, report.reserveTargetMonths)}
            </Text>
          </View>
        )
      })}
    </View>
  )
}
