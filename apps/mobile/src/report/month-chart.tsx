import { formatBRL } from '@myfinances/core'
import type { Analysis } from '@myfinances/core/http/analysis'
import { themes } from '@myfinances/tokens'
import { Pressable, Text, View } from 'react-native'

import { useTheme } from '@/theme/theme-provider'

const BAR_AREA_HEIGHT = 110

const SPENT_KEYS = [
  'essentialCents',
  'avoidableCents',
  'emergencyCents',
  'debtCents',
  'unclassifiedCents',
] as const

function monthLabel(month: string) {
  const [year, number] = month.split('-')
  return `${number}/${year.slice(2)}`
}

/** Entrou × saiu nos 12 meses, com Views (sem biblioteca de gráfico); tocar num mês o escolhe. */
export function MonthChart({
  months,
  selected,
  onSelect,
}: {
  months: Analysis['months']
  selected: string | undefined
  onSelect: (month: string) => void
}) {
  const { resolved } = useTheme()
  const palette = themes[resolved]
  const spentOf = (m: Analysis['months'][number]) =>
    SPENT_KEYS.reduce((sum, key) => sum + m[key], 0)
  const peak = Math.max(
    1,
    ...months.flatMap((m) => [m.incomeCents, spentOf(m)]),
  )

  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-5">
      <Text
        accessibilityRole="header"
        className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
      >
        Entrou e saiu nos 12 meses
      </Text>
      <View className="flex-row gap-4">
        <View className="flex-row items-center gap-2">
          <View
            className="size-2 rounded-full"
            style={{ backgroundColor: palette.income }}
          />
          <Text className="font-label text-xs text-muted-foreground">
            Entrou
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <View
            className="size-2 rounded-full"
            style={{ backgroundColor: palette.destructive }}
          />
          <Text className="font-label text-xs text-muted-foreground">Saiu</Text>
        </View>
      </View>
      <View className="flex-row">
        {months.map((m) => {
          const spent = spentOf(m)
          const active = m.month === selected
          return (
            <Pressable
              key={m.month}
              accessibilityRole="button"
              accessibilityLabel={`${monthLabel(m.month)}: entrou ${formatBRL(m.incomeCents)}, saiu ${formatBRL(spent)}`}
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(m.month)}
              className={`flex-1 items-center gap-1 rounded ${active ? 'bg-muted' : ''}`}
            >
              <View
                className="flex-row items-end gap-px border-b border-border"
                style={{ height: BAR_AREA_HEIGHT }}
              >
                {[
                  { value: m.incomeCents, color: palette.income },
                  { value: spent, color: palette.destructive },
                ].map((bar, index) => (
                  <View
                    // biome-ignore lint/suspicious/noArrayIndexKey: two fixed bars
                    key={index}
                    className="w-1.5 rounded-t-sm"
                    style={{
                      backgroundColor: bar.color,
                      height: Math.max(
                        bar.value > 0 ? 2 : 0,
                        (bar.value / peak) * BAR_AREA_HEIGHT,
                      ),
                    }}
                  />
                ))}
              </View>
              <Text className="font-label text-[9px] text-muted-foreground">
                {monthLabel(m.month)}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
