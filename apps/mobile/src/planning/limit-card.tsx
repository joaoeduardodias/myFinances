import {
  formatBRL,
  isPaceHigh,
  limitStatusText,
  limitTone,
  paceText,
} from '@myfinances/core'
import type { CategoryLimit } from '@myfinances/core/http/limits'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'

function UsageBar({
  category,
  spentCents,
  limitCents,
}: {
  category: string
  spentCents: number
  limitCents: number
}) {
  const ratio = limitCents > 0 ? spentCents / limitCents : 0
  const percent = Math.round(ratio * 100)
  const tone = limitTone(spentCents, limitCents)
  return (
    <View className="flex-row items-center gap-2">
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`Uso de ${category}`}
        accessibilityValue={{ min: 0, max: 100, now: Math.min(100, percent) }}
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <View
          className={`h-full ${tone === 'ok' ? 'bg-primary' : 'bg-destructive'}`}
          style={{ width: `${Math.min(100, ratio * 100)}%` }}
        />
      </View>
      <Text
        className={`font-label-strong text-sm ${tone === 'ok' ? 'text-foreground' : 'text-destructive'}`}
      >{`${percent}%`}</Text>
    </View>
  )
}

/** Um teto: gasto / teto, barra pelo tom, "Passou" ou ritmo alto, e as ações. */
export function LimitCard({
  limit,
  daysElapsed,
  daysInMonth,
  children,
}: {
  limit: CategoryLimit
  daysElapsed: number
  daysInMonth: number
  children: ReactNode
}) {
  const active = limit.status === 'ACTIVE' && limit.limitCents !== null
  const limitCents = limit.limitCents ?? 0
  const status = active ? limitStatusText(limit.spentCents, limitCents) : null
  const paceHigh =
    active &&
    isPaceHigh({
      spentCents: limit.spentCents,
      limitCents,
      daysElapsed,
      daysInMonth,
    })

  return (
    <View
      accessibilityLabel={`Teto de ${limit.category}`}
      className="gap-2 rounded-xl border border-border bg-card p-4"
    >
      <View className="flex-row items-baseline justify-between gap-2">
        <Text className="font-label-strong text-base text-foreground">
          {limit.category}
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          {active
            ? `${formatBRL(limit.spentCents)} de ${formatBRL(limitCents)}`
            : `${formatBRL(limit.spentCents)} no mês`}
        </Text>
      </View>
      {active ? (
        <UsageBar
          category={limit.category}
          spentCents={limit.spentCents}
          limitCents={limitCents}
        />
      ) : null}
      {status ? (
        <Text className="font-label text-xs text-destructive">{status}</Text>
      ) : null}
      {paceHigh ? (
        <Text className="font-label text-xs text-amber-600 dark:text-amber-400">
          {paceText(daysElapsed)}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-2">{children}</View>
    </View>
  )
}
