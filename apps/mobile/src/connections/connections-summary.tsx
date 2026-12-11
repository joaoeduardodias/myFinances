import {
  connectionsSummary,
  formatBRL,
  getApiErrorMessage,
} from '@myfinances/core'
import type { Connection } from '@myfinances/core/http/connections'
import { syncAll } from '@myfinances/core/http/dashboard'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { FormError } from '@/components/form-error'
import { SectionCard } from '@/home/section-card'

import { useInvalidateConnections } from './use-invalidate-connections'

export function ConnectionsSummary({
  connections,
}: {
  connections: Connection[]
}) {
  const invalidate = useInvalidateConnections()
  const [error, setError] = useState<string | null>(null)
  const summary = connectionsSummary(connections)
  const syncEverything = useMutation({
    mutationFn: () => syncAll(true),
    onMutate: () => setError(null),
    onSuccess: () => invalidate(['notifications']),
    onError: async (e) =>
      setError(
        await getApiErrorMessage(
          e,
          'Não foi possível sincronizar agora. Tente novamente.',
        ),
      ),
  })

  return (
    <SectionCard testID="connections-summary">
      <View className="flex-row items-center justify-between gap-3">
        <Text className="font-label-strong text-base text-foreground">
          {`${summary.count} ${summary.count === 1 ? 'instituição' : 'instituições'}`}
        </Text>
        <ActionButton
          label="Sincronizar tudo"
          disabled={syncEverything.isPending}
          onPress={() => syncEverything.mutate()}
        />
      </View>
      <View className="flex-row gap-3">
        <View className="flex-1 gap-1 rounded-lg bg-muted px-4 py-3">
          <Text className="font-label text-xs text-muted-foreground">
            Saldo em contas
          </Text>
          <Text className="font-label-strong text-base text-foreground">
            {formatBRL(summary.balanceCents)}
          </Text>
        </View>
        <View className="flex-1 gap-1 rounded-lg bg-muted px-4 py-3">
          <Text className="font-label text-xs text-muted-foreground">
            Faturas dos cartões
          </Text>
          <Text className="font-label-strong text-base text-foreground">
            {formatBRL(summary.billsCents)}
          </Text>
        </View>
      </View>
      <FormError message={error} />
    </SectionCard>
  )
}
