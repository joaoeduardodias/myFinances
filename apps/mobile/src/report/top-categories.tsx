import { formatBRL, variationText } from '@myfinances/core'
import type { ComparedCategory } from '@myfinances/core/http/reports'
import { Pressable, Text, View } from 'react-native'

/** As maiores categorias do mês com a variação contra o anterior; "Ver todas" desce para a lista completa. */
export function TopCategories({
  categories,
  previousMonth,
  onSeeAll,
}: {
  categories: ComparedCategory[]
  previousMonth: string | null
  onSeeAll: () => void
}) {
  return (
    <View
      accessibilityLabel="Principais categorias"
      className="gap-2 rounded-xl border border-border bg-card p-5"
    >
      <View className="flex-row items-center justify-between gap-2">
        <Text
          accessibilityRole="header"
          className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
        >
          Principais categorias
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={onSeeAll}
          className="min-h-11 justify-center"
        >
          <Text className="font-label-strong text-sm text-primary">
            Ver todas
          </Text>
        </Pressable>
      </View>
      {categories.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Sem gastos neste mês.
        </Text>
      ) : (
        categories.map((c) => {
          const variation = previousMonth
            ? variationText(c.totalCents, c.previousCents, previousMonth)
            : null
          return (
            <View
              key={c.category ?? 'none'}
              className="flex-row items-center justify-between gap-2 py-1"
            >
              <Text
                numberOfLines={1}
                className="flex-1 font-label-strong text-sm text-foreground"
              >
                {c.category ?? 'Sem categoria'}
              </Text>
              <View className="items-end">
                <Text className="font-label-strong text-sm text-foreground">
                  {formatBRL(c.totalCents)}
                </Text>
                {variation ? (
                  <Text className="font-label text-xs text-muted-foreground">
                    {variation}
                  </Text>
                ) : null}
              </View>
            </View>
          )
        })
      )}
    </View>
  )
}
