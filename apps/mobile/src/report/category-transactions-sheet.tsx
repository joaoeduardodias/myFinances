import { formatBRL, formatDate } from '@myfinances/core'
import { listAnalysisTransactions } from '@myfinances/core/http/analysis'
import { useQuery } from '@tanstack/react-query'
import { ActivityIndicator, Text, View } from 'react-native'

import { BottomSheet } from '@/components/bottom-sheet'

/** Transações da categoria no período da análise ('none' = sem categoria). */
export function CategoryTransactionsSheet({
  category,
  month,
  onClose,
}: {
  category: string | 'none' | null
  month: string | undefined
  onClose: () => void
}) {
  const list = useQuery({
    queryKey: ['analysis-transactions', category, month ?? null],
    queryFn: () =>
      listAnalysisTransactions({ category: category ?? 'none', month }),
    enabled: category !== null,
  })
  const title = category === 'none' ? 'Sem categoria' : (category ?? '')

  return (
    <BottomSheet visible={category !== null} title={title} onClose={onClose}>
      {list.isPending ? <ActivityIndicator /> : null}
      {list.isError ? (
        <Text
          accessibilityRole="alert"
          className="font-label text-sm text-foreground"
        >
          Não foi possível carregar as transações.
        </Text>
      ) : null}
      {list.data?.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhuma transação no período.
        </Text>
      ) : null}
      {list.data?.map((t) => (
        <View
          key={t.id}
          className="flex-row items-center gap-3 border-b border-border py-2"
        >
          <View className="flex-1 gap-0.5">
            <Text
              numberOfLines={1}
              className="font-label-strong text-sm text-foreground"
            >
              {t.description}
            </Text>
            <Text className="font-label text-xs text-muted-foreground">
              {`${formatDate(t.date)} · ${t.accountName}`}
            </Text>
          </View>
          <Text
            className={`font-label-strong text-sm ${t.amountCents > 0 ? 'text-income' : 'text-foreground'}`}
          >
            {formatBRL(t.amountCents)}
          </Text>
        </View>
      ))}
    </BottomSheet>
  )
}
