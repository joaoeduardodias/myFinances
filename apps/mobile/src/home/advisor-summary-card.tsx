import type { IsoDate } from '@myfinances/core'
import { formatDate, maskMoneyText } from '@myfinances/core'
import { getAdvisor } from '@myfinances/core/http/advisor'
import { themes } from '@myfinances/tokens'
import { useQuery } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { useRouter } from 'expo-router'
import { Pressable, Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { useTheme } from '@/theme/theme-provider'

/** FINORA gradient card with the advisor summary; the chat lives in the Consultor tab. */
export function AdvisorSummaryCard({ today }: { today: IsoDate }) {
  const { resolved } = useTheme()
  const router = useRouter()
  const { hidden } = useHideValues()
  const { data } = useQuery({ queryKey: ['advisor'], queryFn: getAdvisor })
  const palette = themes[resolved]

  // A failed advisor request must not take the Home down: the card just disappears.
  if (!data) return null

  return (
    <LinearGradient
      testID="advisor-card"
      colors={[palette['ai-from'], palette['ai-to']]}
      style={{ borderRadius: 12, padding: 20, gap: 16 }}
    >
      <Text className="font-label-strong text-xs uppercase tracking-wider text-white/90">
        Consultor
      </Text>
      {data.summary ? (
        <View className="gap-2">
          {data.summary.points.map((point, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: points can repeat
            <View key={`${index}-${point}`} className="flex-row gap-2">
              <Text className="font-label text-base text-white">•</Text>
              <Text className="flex-1 font-label text-base text-white">
                {maskMoneyText(point, hidden)}
              </Text>
            </View>
          ))}
          {data.summary.day !== today ? (
            <Text className="font-label text-sm text-white/90">
              {`Atualizado em ${formatDate(data.summary.day).slice(0, 5)}`}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text className="font-label text-base text-white/90">
          O resumo aparece depois da próxima sincronização.
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Conversar com o consultor"
        onPress={() => router.push('/advisor')}
        className="min-h-12 items-center justify-center rounded-lg bg-white/20 px-4 py-3 active:opacity-80"
      >
        <Text className="font-label-strong text-base text-white">
          Conversar com o consultor
        </Text>
      </Pressable>
    </LinearGradient>
  )
}
