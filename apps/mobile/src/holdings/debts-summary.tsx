import { debtsSummary, formatBRL, summaryCostText } from '@myfinances/core'
import type { Debt } from '@myfinances/core/http/holdings'
import { Text, View } from 'react-native'

import { SectionCard } from '@/home/section-card'

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 gap-1 rounded-lg bg-muted px-4 py-3">
      <Text className="font-label text-xs text-muted-foreground">{label}</Text>
      <Text className="font-label-strong text-base text-foreground">
        {value}
      </Text>
    </View>
  )
}

export function DebtsSummary({ debts }: { debts: Debt[] }) {
  const summary = debtsSummary(debts)
  return (
    <SectionCard testID="debts-summary">
      <View accessibilityLabel="Resumo das dívidas" className="gap-3">
        <Text
          accessibilityRole="header"
          className="font-display text-lg text-foreground"
        >
          Dívidas
        </Text>
        <View className="flex-row gap-3">
          <Figure
            label="Dívida total"
            value={formatBRL(summary.balanceCents)}
          />
          <Figure
            label="Parcelas por mês"
            value={formatBRL(summary.monthlyCents)}
          />
        </View>
        <Figure label="Custo médio" value={summaryCostText(summary)} />
        {summary.hasEstimate ? (
          <Text className="font-label text-xs text-muted-foreground">
            Inclui o saldo estimado dos empréstimos lançados à mão.
          </Text>
        ) : null}
        <Text className="font-label text-xs text-muted-foreground">
          Parcelas por mês só somam contratos mensais. Cheque especial fica de
          fora: a Pluggy manda o limite, e o uso já aparece no saldo da conta.
        </Text>
      </View>
    </SectionCard>
  )
}
