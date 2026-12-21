import type { Dashboard } from '@myfinances/core/http/dashboard'
import { Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { SectionCard, SectionTitle } from './section-card'

function Row({ name, value }: { name: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className="font-label text-sm text-foreground">{name}</Text>
      <Text className="font-label-strong text-sm text-foreground">{value}</Text>
    </View>
  )
}

export function MonthLeftCard({ data }: { data: Dashboard }) {
  const { money } = useHideValues()
  const left = data.monthLeft

  return (
    <SectionCard testID="month-left-card">
      <SectionTitle>Sobra do mês</SectionTitle>
      <Text
        className={`font-display text-4xl ${
          left.totalCents < 0 ? 'text-destructive' : 'text-foreground'
        }`}
      >
        {money(left.totalCents)}
      </Text>
      <View className="gap-3">
        <View className="gap-2 rounded-lg bg-muted px-4 py-3">
          <Text
            accessibilityRole="header"
            className="font-label text-xs text-muted-foreground"
          >
            Tem
          </Text>
          <Row name="Contas e Carteira" value={money(left.cashCents)} />
          <Row name="Investimentos" value={money(left.investmentsCents)} />
        </View>
        <View className="gap-2 rounded-lg bg-muted px-4 py-3">
          <Text
            accessibilityRole="header"
            className="font-label text-xs text-muted-foreground"
          >
            Falta
          </Text>
          <Row name="Faturas" value={money(left.cardBillsCents)} />
          <Row
            name={`Contas do mês (${left.billsCount})`}
            value={money(left.billsCents)}
          />
        </View>
      </View>
    </SectionCard>
  )
}
