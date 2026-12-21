import {
  formatBRL,
  recurrenceRuleText,
  recurrenceSourceText,
  recurrenceStatusText,
  shortMonth,
} from '@myfinances/core'
import type { Recurrence } from '@myfinances/core/http/recurrences'
import { Pressable, Text, View } from 'react-native'

/** Rule and source line: "Todo dia 5 · Nubank". */
export function recurrenceSubtitle(r: Recurrence): string {
  return `${recurrenceRuleText(r)} · ${recurrenceSourceText(r)}`
}

/** Month status as a pill; late income is a notice, not a debt, so it is not red. */
export function StatusChip({ recurrence }: { recurrence: Recurrence }) {
  const status = recurrence.monthStatus
  if (!status) return null
  const tone =
    status.state === 'PAID'
      ? 'bg-income/15 text-income'
      : status.state === 'LATE' && recurrence.direction === 'OUT'
        ? 'bg-destructive/15 text-destructive'
        : 'bg-attention/15 text-attention'
  const [background, text] = tone.split(' ')
  return (
    <View className={`self-start rounded-full px-2 py-0.5 ${background}`}>
      <Text className={`font-label-strong text-xs ${text}`}>
        {recurrenceStatusText(status, recurrence.direction)}
      </Text>
    </View>
  )
}

export function Amount({ recurrence }: { recurrence: Recurrence }) {
  const isIn = recurrence.direction === 'IN'
  return (
    <Text
      className={`font-label-strong text-sm ${isIn ? 'text-income' : 'text-foreground'}`}
    >
      {`${isIn ? '+' : '−'}${formatBRL(recurrence.expectedAmountCents)}`}
    </Text>
  )
}

export function LoanProgress({ recurrence }: { recurrence: Recurrence }) {
  const loan = recurrence.loan
  if (!loan) return null
  if (loan.remaining === null || loan.remainingCents === null) {
    return (
      <Text className="font-label text-xs text-muted-foreground">
        sem total informado
      </Text>
    )
  }
  const paid = recurrence.linkedCount
  const percent = Math.round((paid / (paid + loan.remaining || 1)) * 100)
  const end = loan.endMonth ? ` · até ${shortMonth(loan.endMonth)}` : ''
  return (
    <View className="gap-1">
      <Text className="font-label text-xs text-muted-foreground">
        {`${loan.remaining === 1 ? 'falta 1 parcela' : `faltam ${loan.remaining} parcelas`} · ${formatBRL(loan.remainingCents)}${end}`}
      </Text>
      <View className="h-1.5 overflow-hidden rounded-full bg-muted">
        <View className="h-full bg-income" style={{ width: `${percent}%` }} />
      </View>
    </View>
  )
}

/** Row of the active list; the whole row opens the detail. */
export function RecurrenceItem({
  recurrence,
  onPress,
}: {
  recurrence: Recurrence
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={recurrence.description}
      onPress={onPress}
      className="min-h-14 gap-1 px-4 py-3 active:opacity-80"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-0.5">
          <Text
            numberOfLines={1}
            className="font-label-strong text-base text-foreground"
          >
            {recurrence.description}
          </Text>
          <Text className="font-label text-xs text-muted-foreground">
            {recurrenceSubtitle(recurrence)}
          </Text>
        </View>
        <Amount recurrence={recurrence} />
      </View>
      <StatusChip recurrence={recurrence} />
      <LoanProgress recurrence={recurrence} />
    </Pressable>
  )
}
