import type { Dashboard } from '@myfinances/core/http/dashboard'
import { Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { SectionCard, SectionTitle } from './section-card'

/** Month result as in the flow: credits - debits - card purchases of the current month. */
export function monthResultCents(flow: Dashboard['flow']): number {
  const current = flow.at(-1)
  return current
    ? current.creditCents - current.debitCents - current.cardCents
    : 0
}

function limitShare({ limitCents, limitUsedCents }: Dashboard['cards']) {
  if (!limitCents || limitCents <= 0) return null
  return Math.round(Math.min(Math.max(limitUsedCents / limitCents, 0), 1) * 100)
}

export function NetWorthCard({ data }: { data: Dashboard }) {
  const { hidden, money } = useHideValues()
  const result = monthResultCents(data.flow)
  const sign = hidden || result < 0 ? '' : '+'
  const share = limitShare(data.cards)
  const bankNames = data.banks.groups.map((group) => group.name).join(', ')

  return (
    <SectionCard testID="net-worth-card">
      <SectionTitle>Seu patrimônio</SectionTitle>
      <View className="flex-row flex-wrap items-center gap-x-3 gap-y-2">
        <Text className="font-display text-4xl text-foreground">
          {money(data.netWorthCents)}
        </Text>
        <View
          className={`rounded-full px-2.5 py-0.5 ${result < 0 ? 'bg-destructive/10' : 'bg-income/10'}`}
        >
          <Text
            className={`font-label-strong text-xs ${result < 0 ? 'text-destructive' : 'text-income'}`}
          >
            {`${sign}${money(result)} este mês`}
          </Text>
        </View>
      </View>
      <View className="gap-3">
        <View className="gap-1 rounded-lg bg-muted px-4 py-3">
          <Text className="font-label text-xs text-muted-foreground">
            Saldo em contas
          </Text>
          <Text className="font-label-strong text-lg text-foreground">
            {money(data.banks.totalCents)}
          </Text>
          {bankNames ? (
            <Text
              numberOfLines={1}
              className="font-label text-xs text-muted-foreground"
            >
              {`Bancos: ${bankNames}`}
            </Text>
          ) : null}
        </View>
        <View className="gap-1 rounded-lg bg-muted px-4 py-3">
          <Text className="font-label text-xs text-muted-foreground">
            Cartões
          </Text>
          <Text className="font-label-strong text-lg text-foreground">
            {money(data.cards.totalCents)}
          </Text>
          {share !== null ? (
            <Text className="font-label text-xs text-muted-foreground">
              {`${share}% do limite usado`}
            </Text>
          ) : null}
        </View>
      </View>
    </SectionCard>
  )
}
