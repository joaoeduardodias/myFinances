import { formatDate, monthProgress } from '@myfinances/core'
import type { Dashboard } from '@myfinances/core/http/dashboard'
import { Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { SectionCard, SectionTitle } from './section-card'

/** "Quanto posso gastar", with the month progress bar and the per-day line. */
export function SpendCard({ data }: { data: Dashboard }) {
  const { money } = useHideValues()
  const { nextIncome, windowEnd } = data
  const { day, daysInMonth } = monthProgress(data.today)
  const perDayTarget = nextIncome
    ? `${nextIncome.description} (${formatDate(nextIncome.date)})`
    : `o fim do mês (${formatDate(windowEnd)})`

  return (
    <SectionCard testID="spend-card">
      <SectionTitle>Quanto posso gastar</SectionTitle>
      <Text
        className={`font-display text-4xl ${data.availableCents < 0 ? 'text-destructive' : 'text-foreground'}`}
      >
        {money(data.availableCents)}
      </Text>
      <Text className="font-label text-base text-muted-foreground">
        {`${money(data.perDayCents)}/dia até ${perDayTarget}`}
      </Text>
      <View className="gap-2">
        <Text className="font-label text-xs text-muted-foreground">
          {`Dias decorridos: ${day}/${daysInMonth}`}
        </Text>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Dias decorridos do mês"
          accessibilityValue={{ min: 0, max: daysInMonth, now: day }}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <View
            className="h-full rounded-full bg-primary"
            style={{ width: `${(day / daysInMonth) * 100}%` }}
          />
        </View>
      </View>
    </SectionCard>
  )
}
