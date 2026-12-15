import { dueTimeline, formatBRL, formatDate } from '@myfinances/core'
import type { Dashboard } from '@myfinances/core/http/dashboard'
import { ScrollView, Text, View } from 'react-native'

const KIND_LABEL = {
  BILL: 'Fatura',
  RECURRENCE: 'Recorrente',
  INCOME: 'Recebimento',
}

/** Faixa rolável com o "A pagar" até o próximo recebimento e o recebimento no fim. */
export function DueTimeline({ dashboard }: { dashboard: Dashboard }) {
  const items = dueTimeline(dashboard)
  return (
    <View accessibilityLabel="Cronograma" className="gap-2">
      <Text
        accessibilityRole="header"
        className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
      >
        Cronograma
      </Text>
      {items.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nada a pagar até o próximo recebimento.
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-3"
        >
          {items.map((item) => (
            <View
              key={item.key}
              className="w-40 gap-1 rounded-xl border border-border bg-card p-3"
            >
              <Text className="font-label text-xs text-muted-foreground">
                {`${formatDate(item.date).slice(0, 5)} · ${KIND_LABEL[item.kind]}`}
              </Text>
              <Text
                numberOfLines={1}
                className="font-label-strong text-sm text-foreground"
              >
                {item.description}
              </Text>
              <Text
                className={`font-label-strong text-base ${item.amountCents < 0 ? 'text-destructive' : 'text-income'}`}
              >
                {formatBRL(item.amountCents)}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  )
}
