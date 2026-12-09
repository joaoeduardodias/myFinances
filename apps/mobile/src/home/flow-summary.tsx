import { flowMonthResultCents } from '@myfinances/core'
import type { FlowMonth } from '@myfinances/core/http/dashboard'
import { Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'

const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
})

/** Delta against the previous month; going up is good or bad depending on the indicator. */
function Delta({
  current,
  previous,
  upIsGood,
}: {
  current: number
  previous: number
  upIsGood: boolean
}) {
  const { money } = useHideValues()
  if (previous === 0 || current === previous) {
    return (
      <Text className="font-label text-xs text-muted-foreground">
        {`Mês anterior: ${money(previous)}`}
      </Text>
    )
  }
  const ratio = (current - previous) / Math.abs(previous)
  const good = ratio > 0 === upIsGood
  return (
    <View className="flex-row flex-wrap items-center gap-x-1.5">
      <Text
        className={`font-label-strong text-xs ${good ? 'text-income' : 'text-destructive'}`}
      >
        {percent.format(ratio)}
      </Text>
      <Text className="font-label text-xs text-muted-foreground">
        {`vs mês anterior (${money(previous)})`}
      </Text>
    </View>
  )
}

function Kpi({
  label,
  valueCents,
  tone,
  children,
}: {
  label: string
  valueCents: number
  tone: string
  children?: React.ReactNode
}) {
  const { money } = useHideValues()
  return (
    <View className="gap-1 rounded-xl border border-border bg-card p-4">
      <Text className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </Text>
      <Text className={`font-display text-2xl ${tone}`}>
        {money(valueCents)}
      </Text>
      {children}
    </View>
  )
}

/** Month indicators: credits, debits, card purchases and the result, against the previous month. */
export function FlowSummary({ flow }: { flow: FlowMonth[] }) {
  const current = flow.at(-1)
  const previous = flow.at(-2)
  if (!current) return null
  const result = flowMonthResultCents(current)

  return (
    <View testID="flow-summary" className="gap-3">
      <Kpi
        label="Créditos no mês"
        valueCents={current.creditCents}
        tone="text-income"
      >
        {previous ? (
          <Delta
            current={current.creditCents}
            previous={previous.creditCents}
            upIsGood
          />
        ) : null}
      </Kpi>
      <Kpi
        label="Débitos no mês"
        valueCents={current.debitCents}
        tone="text-destructive"
      >
        {previous ? (
          <Delta
            current={current.debitCents}
            previous={previous.debitCents}
            upIsGood={false}
          />
        ) : null}
      </Kpi>
      <Kpi
        label="Compras no cartão no mês"
        valueCents={current.cardCents}
        tone="text-foreground"
      >
        {previous ? (
          <Delta
            current={current.cardCents}
            previous={previous.cardCents}
            upIsGood={false}
          />
        ) : null}
      </Kpi>
      <Kpi
        label="Resultado do mês"
        valueCents={result}
        tone={result < 0 ? 'text-destructive' : 'text-income'}
      >
        <Text className="font-label text-xs text-muted-foreground">
          Créditos − débitos − cartão
        </Text>
      </Kpi>
    </View>
  )
}
