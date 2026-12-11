import {
  connectionStatusLabel,
  consentInfo,
  getApiErrorMessage,
  isConnectionProblem,
  isRevoked,
} from '@myfinances/core'
import {
  type Connection,
  deleteConnection,
  revokeConnection,
  syncConnection,
} from '@myfinances/core/http/connections'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { SectionCard } from '@/home/section-card'

import { ConnectionAccounts } from './connection-accounts'
import { useInvalidateConnections } from './use-invalidate-connections'

const saoPauloDateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
})

const REVOKE_TEXT =
  'O app deixa de receber dados deste banco. O que já foi importado continua no app.'
const DELETE_TEXT =
  'Isto apaga as contas deste banco, todas as transações delas, as faturas do cartão e as recorrentes dessas contas. Esta ação não pode ser desfeita.'

type Confirming = 'revoke' | 'delete' | null

export function ConnectionCard({
  connection,
  renewing,
  onRenew,
}: {
  connection: Connection
  renewing: boolean
  onRenew: (connection: Connection) => void
}) {
  const invalidate = useInvalidateConnections()
  const [confirming, setConfirming] = useState<Confirming>(null)
  const [error, setError] = useState<string | null>(null)

  async function fail(error: unknown, fallback: string) {
    setError(await getApiErrorMessage(error, fallback))
  }

  const sync = useMutation({
    mutationFn: () => syncConnection(connection.id),
    onMutate: () => setError(null),
    onSuccess: () => invalidate(['notifications']),
    onError: (e) =>
      fail(e, 'Não foi possível sincronizar agora. Tente novamente.'),
  })
  const revoke = useMutation({
    mutationFn: () => revokeConnection(connection.id),
    onMutate: () => setError(null),
    onSuccess: () => {
      setConfirming(null)
      return invalidate()
    },
    onError: (e) =>
      fail(e, 'Não foi possível revogar o acesso. Tente novamente.'),
  })
  const remove = useMutation({
    mutationFn: () => deleteConnection(connection.id),
    onMutate: () => setError(null),
    onSuccess: () => invalidate(),
    onError: (e) =>
      fail(e, 'Não foi possível excluir a conexão. Tente novamente.'),
  })

  const name = connection.connectorName
  const revoked = isRevoked(connection)
  const consent = revoked
    ? null
    : consentInfo(connection.consentExpiresAt, new Date())
  const problem = isConnectionProblem(connection.status)
  const busy = sync.isPending || revoke.isPending || remove.isPending

  return (
    <SectionCard testID={`connection-${connection.id}`}>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text
          accessibilityRole="header"
          className="font-display text-lg text-foreground"
        >
          {name}
        </Text>
        <View
          className={`rounded-full border px-2.5 py-0.5 ${problem ? 'border-destructive' : 'border-border'}`}
        >
          <Text
            className={`font-label-strong text-xs ${problem ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {connectionStatusLabel(connection.status)}
          </Text>
        </View>
      </View>

      <View className="gap-1">
        {revoked ? (
          <Text className="font-label text-sm text-muted-foreground">
            Os dados importados continuam no app.
          </Text>
        ) : null}
        {consent ? (
          <Text
            className={`font-label text-sm ${consent.tone === 'ok' ? 'text-muted-foreground' : 'text-destructive'}`}
          >
            {consent.text}
          </Text>
        ) : null}
        <Text className="font-label text-sm text-muted-foreground">
          {connection.lastSyncedAt
            ? `Última sincronização: ${saoPauloDateTime.format(new Date(connection.lastSyncedAt))}`
            : 'Ainda não sincronizada'}
        </Text>
        {connection.lastError ? (
          <Text className="font-label text-sm text-destructive">
            {`Último erro: ${connection.lastError}`}
          </Text>
        ) : null}
      </View>

      <ConnectionAccounts connection={connection} />
      <FormError message={error} />

      {confirming ? (
        <View className="gap-3 rounded-lg border border-border p-3">
          <Text className="font-label text-sm text-foreground">
            {confirming === 'revoke'
              ? REVOKE_TEXT
              : revoked
                ? DELETE_TEXT
                : `${DELETE_TEXT} O acesso na Pluggy também é revogado.`}
          </Text>
          <SubmitButton
            label={confirming === 'revoke' ? 'Revogar acesso' : 'Excluir dados'}
            loading={revoke.isPending || remove.isPending}
            onPress={() =>
              confirming === 'revoke' ? revoke.mutate() : remove.mutate()
            }
          />
          <ActionButton label="Cancelar" onPress={() => setConfirming(null)} />
        </View>
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {revoked ? null : (
            <>
              <ActionButton
                label="Sincronizar"
                accessibilityLabel={`Sincronizar ${name}`}
                disabled={busy}
                onPress={() => sync.mutate()}
              />
              <ActionButton
                label="Renovar autorização"
                accessibilityLabel={`Renovar autorização de ${name}`}
                disabled={busy || renewing}
                onPress={() => onRenew(connection)}
              />
              <ActionButton
                label="Revogar acesso"
                accessibilityLabel={`Revogar acesso de ${name}`}
                disabled={busy}
                onPress={() => setConfirming('revoke')}
              />
            </>
          )}
          <ActionButton
            label="Excluir dados"
            accessibilityLabel={`Excluir dados de ${name}`}
            tone="destructive"
            disabled={busy}
            onPress={() => setConfirming('delete')}
          />
        </View>
      )}
    </SectionCard>
  )
}
