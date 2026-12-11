import {
  annualRateText,
  debtOriginText,
  debtProgressText,
  formatBRL,
  formatShortMonth,
  overdueText,
} from '@myfinances/core'
import type { Debt } from '@myfinances/core/http/holdings'
import { Text, View } from 'react-native'

import { SectionCard } from '@/home/section-card'

const small = 'font-label text-xs text-muted-foreground'

export function DebtCard({ debt }: { debt: Debt }) {
  const origin = debtOriginText(debt)
  const progress = debtProgressText(debt)
  const overdue = overdueText(debt.overdueInstallments)

  return (
    <SectionCard testID={`debt-${debt.id}`}>
      <View accessibilityLabel={`Contrato ${debt.name}`} className="gap-3">
        <View className="flex-row flex-wrap items-start justify-between gap-2">
          <View className="flex-1 gap-0.5">
            <Text className="font-label-strong text-base text-foreground">
              {debt.name}
            </Text>
            {origin ? <Text className={small}>{origin}</Text> : null}
          </View>
          {debt.source === 'MANUAL' ? (
            <View className="rounded-full border border-border px-2.5 py-0.5">
              <Text className="font-label-strong text-xs text-muted-foreground">
                Lançado à mão
              </Text>
            </View>
          ) : null}
        </View>

        <View className="flex-row gap-3 rounded-lg bg-muted px-4 py-3">
          <View className="flex-1 gap-0.5">
            <Text className={small}>
              {debt.balanceEstimated ? 'Saldo estimado' : 'Saldo devedor'}
            </Text>
            <Text className="font-label-strong text-sm text-foreground">
              {debt.balanceCents === null
                ? 'Desconhecido'
                : formatBRL(debt.balanceCents)}
            </Text>
            {progress ? <Text className={small}>{progress}</Text> : null}
          </View>
          <View className="flex-1 items-end gap-0.5">
            <Text className={small}>Parcela</Text>
            <Text className="font-label-strong text-sm text-foreground">
              {debt.monthlyPaymentCents === null
                ? 'Sem parcela mensal'
                : `${formatBRL(debt.monthlyPaymentCents)} / mês`}
            </Text>
            {debt.endsOn ? (
              <Text
                className={small}
              >{`termina em ${formatShortMonth(debt.endsOn)}`}</Text>
            ) : null}
          </View>
        </View>

        <View className="flex-row flex-wrap justify-between gap-2">
          <Text className={small}>
            {debt.annualRate === null
              ? 'Sem CET informado'
              : annualRateText(debt.annualRate)}
          </Text>
          {overdue ? (
            <Text className="font-label-strong text-xs text-destructive">
              {overdue}
            </Text>
          ) : null}
        </View>
      </View>
    </SectionCard>
  )
}
