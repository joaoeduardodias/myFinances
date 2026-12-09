import type { FlowMonth } from '@myfinances/core/http/dashboard'
import { themes } from '@myfinances/tokens'
import { Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { useTheme } from '@/theme/theme-provider'
import { SectionCard, SectionTitle } from './section-card'

const BAR_AREA_HEIGHT = 120

const SERIES = [
  { key: 'creditCents', label: 'Créditos', color: 'income' },
  { key: 'debitCents', label: 'Débitos', color: 'destructive' },
  { key: 'cardCents', label: 'Compras no cartão', color: 'chart-4' },
] as const

function monthLabel(month: string) {
  const [year, number] = month.split('-')
  return `${number}/${year.slice(2)}`
}

function fullMonthLabel(month: string) {
  const [year, number] = month.split('-')
  return `${number}/${year}`
}

/** Last 12 months as grouped bars drawn with plain Views (no chart dependency). */
export function FlowChart({ flow }: { flow: FlowMonth[] }) {
  const { money } = useHideValues()
  const { resolved } = useTheme()
  const palette = themes[resolved]
  const peak = Math.max(
    1,
    ...flow.flatMap((m) => SERIES.map(({ key }) => m[key])),
  )
  const description = flow
    .map(
      (m) =>
        `${fullMonthLabel(m.month)} créditos ${money(m.creditCents)}, débitos ${money(m.debitCents)}, cartão ${money(m.cardCents)}`,
    )
    .join('; ')

  return (
    <SectionCard testID="flow-chart">
      <View className="gap-1">
        <SectionTitle>Evolução mensal</SectionTitle>
        <Text className="font-label text-xs text-muted-foreground">
          Últimos 12 meses, sem transferências
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
        {SERIES.map(({ key, label, color }) => (
          <View key={key} className="flex-row items-center gap-2">
            <View
              className="size-2 rounded-full"
              style={{ backgroundColor: palette[color] }}
            />
            <Text className="font-label text-xs text-muted-foreground">
              {label}
            </Text>
          </View>
        ))}
      </View>
      <View className="gap-1">
        <Text className="self-end font-label text-xs text-muted-foreground">
          {`Máximo ${money(peak)}`}
        </Text>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Gráfico da evolução mensal: ${description}`}
          className="flex-row"
        >
          {flow.map((m) => (
            <View key={m.month} className="flex-1 items-center gap-1">
              <View
                className="flex-row items-end gap-px border-b border-border"
                style={{ height: BAR_AREA_HEIGHT }}
              >
                {SERIES.map(({ key, color }) => (
                  <View
                    key={key}
                    className="w-1 rounded-t-sm"
                    style={{
                      backgroundColor: palette[color],
                      height: Math.max(
                        m[key] > 0 ? 2 : 0,
                        (m[key] / peak) * BAR_AREA_HEIGHT,
                      ),
                    }}
                  />
                ))}
              </View>
              <Text className="font-label text-[9px] text-muted-foreground">
                {monthLabel(m.month)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </SectionCard>
  )
}
