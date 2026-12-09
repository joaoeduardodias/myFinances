import { dueLabel, formatDate, type IsoDate } from '@myfinances/core'
import type { Payable } from '@myfinances/core/http/dashboard'
import { Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { SectionCard, SectionTitle } from './section-card'

function PayableRow({ payable, today }: { payable: Payable; today: IsoDate }) {
  const { money } = useHideValues()
  const overdue = payable.dueDate < today
  return (
    <View className="flex-row items-center gap-3 py-2">
      <View className="flex-1 gap-1">
        <Text
          numberOfLines={1}
          className="font-label-strong text-base text-foreground"
        >
          {payable.description}
        </Text>
        <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
          <View className="rounded bg-muted px-1.5 py-0.5">
            <Text className="font-label text-xs text-foreground">
              {formatDate(payable.dueDate).slice(0, 5)}
            </Text>
          </View>
          <Text
            className={`font-label text-xs ${overdue ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {dueLabel(payable.dueDate, today)}
          </Text>
          <Text className="font-label text-xs text-muted-foreground">
            {payable.kind === 'BILL' ? 'Fatura' : 'Recorrente'}
          </Text>
        </View>
      </View>
      <Text className="font-label-strong text-base text-destructive">
        {money(payable.amountCents)}
      </Text>
    </View>
  )
}

/** What leaves the balance in "Quanto posso gastar": overdue first, then upcoming until `windowEnd`. */
export function PayablesCard({
  payables,
  totalCents,
  today,
  windowEnd,
}: {
  payables: Payable[]
  totalCents: number
  today: IsoDate
  windowEnd: IsoDate
}) {
  const { money } = useHideValues()
  const groups = [
    { label: 'Vencidas', items: payables.filter((p) => p.dueDate < today) },
    { label: 'A vencer', items: payables.filter((p) => p.dueDate >= today) },
  ].filter((group) => group.items.length > 0)

  return (
    <SectionCard testID="payables-card">
      <SectionTitle>Próximos compromissos</SectionTitle>
      <View className="gap-1">
        <Text className="font-label text-xs text-muted-foreground">
          A pagar
        </Text>
        <Text
          className={`font-display text-3xl ${totalCents > 0 ? 'text-destructive' : 'text-foreground'}`}
        >
          {money(totalCents)}
        </Text>
      </View>
      {groups.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          {`Nada a pagar até ${formatDate(windowEnd)}.`}
        </Text>
      ) : (
        groups.map((group) => (
          <View
            key={group.label}
            accessibilityLabel={group.label}
            className="gap-1"
          >
            <Text className="font-label-strong text-xs text-muted-foreground">
              {group.label}
            </Text>
            {group.items.map((payable) => (
              <PayableRow
                key={`${payable.kind}:${payable.refId}:${payable.dueDate}`}
                payable={payable}
                today={today}
              />
            ))}
          </View>
        ))
      )}
    </SectionCard>
  )
}
