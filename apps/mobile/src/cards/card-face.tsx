import { cardGradientFor, formatBRL } from '@myfinances/core'
import {
  BILL_STATUS_LABELS,
  type Bill,
  type CardAccount,
} from '@myfinances/core/http/cards'
import { LinearGradient } from 'expo-linear-gradient'
import { Text, View } from 'react-native'

/** Front of a physical card: name, last digits, bill and cycle days. */
export function CardFace({
  account,
  bill,
}: {
  account: CardAccount
  bill?: Bill
}) {
  const gradient = cardGradientFor(account.name)
  return (
    <LinearGradient
      colors={[gradient.from, gradient.to]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        aspectRatio: 86 / 54,
        borderRadius: 16,
        padding: 20,
        justifyContent: 'space-between',
      }}
    >
      <Text numberOfLines={1} className="font-display text-lg text-white">
        {account.name}
      </Text>
      <Text className="font-label text-base tracking-widest text-white">
        {`•••• ${account.number ?? '••••'}`}
      </Text>
      <View className="flex-row items-end justify-between gap-3">
        <View className="shrink">
          <Text className="font-label text-xs uppercase text-white">
            {bill
              ? `Fatura ${BILL_STATUS_LABELS[bill.status].toLowerCase()}`
              : 'Sem fatura'}
          </Text>
          <Text className="font-display text-xl text-white">
            {bill ? formatBRL(bill.amountCents) : '—'}
          </Text>
        </View>
        <Text className="font-label text-xs text-white">
          {`Fecha ${account.closingDay ?? '-'} · vence ${account.dueDay ?? '-'}`}
        </Text>
      </View>
    </LinearGradient>
  )
}
