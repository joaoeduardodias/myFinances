import {
  formatBRL,
  formatShortMonth,
  goalHistoryPoints,
  goalProjectionPoints,
} from '@myfinances/core'
import type { GoalDetail } from '@myfinances/core/http/goals'
import { useState } from 'react'
import { Text, View } from 'react-native'

import { ChoiceChips } from '@/components/choice-chips'

const BAR_AREA_HEIGHT = 100

const VIEWS = [
  { value: 'history', label: 'Histórico' },
  { value: 'projection', label: 'Projeção' },
] as const

/** Saved amount per month as plain View bars (no chart dependency), like the Home chart. */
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
      ? goalHistoryPoints(detail)
      : goalProjectionPoints(detail.goal, currentMonth)
  const peak = Math.max(1, ...points.map((p) => p.savedCents))

  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-5">
      <Text
        accessibilityRole="header"
        className="font-label-strong text-base text-foreground"
      >
        Evolução
      </Text>
      <ChoiceChips
        label="Ver"
        options={[...VIEWS]}
        value={view}
        onChange={setView}
      />
      {points.length < 2 ? (
        <Text className="font-label text-sm text-muted-foreground">
          {view === 'history'
            ? 'A curva aparece a partir do segundo mês com valores.'
            : 'Sem projeção: defina um aporte mensal ou um rendimento.'}
        </Text>
      ) : (
        <>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Evolução da meta: ${points.map((p) => `${formatShortMonth(p.month)} ${formatBRL(p.savedCents)}`).join('; ')}`}
            className="flex-row items-end gap-px border-b border-border"
            style={{ height: BAR_AREA_HEIGHT }}
          >
            {points.map((p) => (
              <View
                key={p.month}
                className={`flex-1 rounded-t-sm ${view === 'projection' ? 'bg-primary/50' : 'bg-primary'}`}
                style={{
                  height: Math.max(
                    p.savedCents > 0 ? 2 : 0,
                    (p.savedCents / peak) * BAR_AREA_HEIGHT,
                  ),
                }}
              />
            ))}
          </View>
          <View className="flex-row justify-between">
            <Text className="font-label text-xs text-muted-foreground">
              {formatShortMonth(points[0].month)}
            </Text>
            <Text className="font-label text-xs text-muted-foreground">
              {formatShortMonth(points[points.length - 1].month)}
            </Text>
          </View>
        </>
      )}
    </View>
  )
}
