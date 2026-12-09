import { Text, View } from 'react-native'

import { useHideValues } from '@/components/hide-values'

interface StatementSummaryProps {
  totals: { incomeCents: number; expenseCents: number; netCents: number }
}

export function StatementSummary({ totals }: StatementSummaryProps) {
  const { money } = useHideValues()
  const items = [
    { label: 'Entradas', cents: totals.incomeCents, className: 'text-income' },
    {
      label: 'Saídas',
      cents: totals.expenseCents,
      className: 'text-destructive',
    },
    {
      label: 'Líquido no filtro',
      cents: totals.netCents,
      className: 'text-foreground',
    },
  ]
  return (
    <View accessibilityLabel="Resumo do período" className="flex-row gap-2">
      {items.map((item) => (
        <View
          key={item.label}
          className="flex-1 rounded-lg border border-border bg-card p-3"
        >
          <Text className="font-label text-xs text-muted-foreground">
            {item.label}
          </Text>
          <Text className={`font-label-strong text-sm ${item.className}`}>
            {money(item.cents)}
          </Text>
        </View>
      ))}
    </View>
  )
}
