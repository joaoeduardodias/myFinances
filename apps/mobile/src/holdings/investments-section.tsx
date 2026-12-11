import {
  formatBRL,
  investmentDetailsText,
  investmentOriginText,
  investmentsSummary,
} from '@myfinances/core'
import { listInvestments } from '@myfinances/core/http/holdings'
import { useQuery } from '@tanstack/react-query'
import { ActivityIndicator, Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { SectionCard } from '@/home/section-card'

export function InvestmentsSection() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['investments'],
    queryFn: listInvestments,
  })

  return (
    <SectionCard testID="investments">
      <View accessibilityLabel="Investimentos" className="gap-4">
        <View className="flex-row items-center justify-between gap-3">
          <Text
            accessibilityRole="header"
            className="font-display text-lg text-foreground"
          >
            Investimentos
          </Text>
          {data && data.length > 0 ? (
            <Text className="font-label-strong text-base text-foreground">
              {formatBRL(investmentsSummary(data).balanceCents)}
            </Text>
          ) : null}
        </View>

        {isPending ? <ActivityIndicator /> : null}
        {isError ? (
          <View className="gap-2">
            <Text
              accessibilityRole="alert"
              className="font-label text-sm text-foreground"
            >
              Não foi possível carregar os investimentos.
            </Text>
            <ActionButton
              label="Tentar novamente"
              onPress={() => void refetch()}
            />
          </View>
        ) : null}
        {data?.length === 0 ? (
          <Text className="font-label text-sm text-muted-foreground">
            Nenhum investimento chegou pela Pluggy.
          </Text>
        ) : null}
        {data?.map((investment, index) => {
          const origin = investmentOriginText(investment)
          const details = investmentDetailsText(investment)
          return (
            <View
              key={investment.id}
              accessibilityLabel={investment.name}
              className={`flex-row items-start justify-between gap-3 ${index > 0 ? 'border-t border-border pt-3' : ''}`}
            >
              <View className="flex-1 gap-0.5">
                <Text className="font-label-strong text-sm text-foreground">
                  {investment.name}
                </Text>
                {origin ? (
                  <Text className="font-label text-xs text-muted-foreground">
                    {origin}
                  </Text>
                ) : null}
                {details ? (
                  <Text className="font-label text-xs text-muted-foreground">
                    {details}
                  </Text>
                ) : null}
              </View>
              <View className="items-end gap-0.5">
                <Text className="font-label-strong text-sm text-foreground">
                  {formatBRL(investment.balanceCents)}
                </Text>
                {investment.investedCents !== null ? (
                  <Text className="font-label text-xs text-muted-foreground">
                    {`aplicado ${formatBRL(investment.investedCents)}`}
                  </Text>
                ) : null}
              </View>
            </View>
          )
        })}
      </View>
    </SectionCard>
  )
}
