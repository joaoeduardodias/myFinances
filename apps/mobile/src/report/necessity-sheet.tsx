import {
  listCategoryNecessities,
  type Necessity,
  setCategoryNecessity,
} from '@myfinances/core/http/analysis'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ActivityIndicator, Alert, Text } from 'react-native'

import { BottomSheet } from '@/components/bottom-sheet'
import { ChoiceChips } from '@/components/choice-chips'

const OPTIONS: { value: Necessity; label: string }[] = [
  { value: 'ESSENTIAL', label: 'Essencial' },
  { value: 'AVOIDABLE', label: 'Evitável' },
]

/** Padrão essencial/evitável de cada categoria; cada transação pode ter a própria marca. */
export function NecessitySheet({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const list = useQuery({
    queryKey: ['category-necessities'],
    queryFn: listCategoryNecessities,
    enabled: visible,
  })
  const save = useMutation({
    mutationFn: (v: { category: string; necessity: Necessity }) =>
      setCategoryNecessity(v.category, v.necessity),
    onSuccess: () =>
      Promise.all(
        [
          'category-necessities',
          'analysis',
          'analysis-transactions',
          'reports',
        ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      ),
    onError: () =>
      Alert.alert(
        'Essencial ou evitável',
        'Não foi possível salvar o padrão. Tente novamente.',
      ),
  })

  return (
    <BottomSheet
      visible={visible}
      title="Essencial ou evitável"
      onClose={onClose}
    >
      <Text className="font-label text-sm text-muted-foreground">
        Padrão de cada categoria. Cada transação pode ter a própria marca.
      </Text>
      {list.isPending ? <ActivityIndicator /> : null}
      {list.isError ? (
        <Text
          accessibilityRole="alert"
          className="font-label text-sm text-foreground"
        >
          Não foi possível carregar os padrões.
        </Text>
      ) : null}
      {list.data?.map((c) => (
        <ChoiceChips
          key={c.category}
          label={`Padrão de ${c.category}`}
          options={OPTIONS}
          value={c.necessity}
          onChange={(necessity) =>
            save.mutate({ category: c.category, necessity })
          }
        />
      ))}
    </BottomSheet>
  )
}
