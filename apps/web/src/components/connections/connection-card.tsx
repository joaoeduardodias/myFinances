import {
  connectionStatusLabel,
  consentInfo,
  getApiErrorMessage,
  isConnectionProblem,
  isRevoked,
} from '@myfinances/core'
import { useMutation } from '@tanstack/react-query'
import {
  KeyRound,
  RefreshCw,
  Trash2,
  TriangleAlert,
  Unplug,
} from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { type Connection, syncConnection } from '@/http/connections'

import { ConnectionAccounts } from './connection-accounts'
import { useInvalidateConnections } from './use-invalidate-connections'

const saoPauloDateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
})

export function ConnectionCard({
  connection,
  renewing,
  onRenew,
  onRevoke,
  onDelete,
}: {
  connection: Connection
  renewing: boolean
  onRenew: (connection: Connection) => void
  onRevoke: (connection: Connection) => void
  onDelete: (connection: Connection) => void
}) {
  const invalidate = useInvalidateConnections()
  const sync = useMutation({
    mutationFn: (id: string) => syncConnection(id),
    onSuccess: () => invalidate(['notifications']),
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'Não foi possível sincronizar agora. Tente novamente.',
        ),
      ),
  })

  const name = connection.connectorName
  const revoked = isRevoked(connection)
  const consent = revoked
    ? null
    : consentInfo(connection.consentExpiresAt, new Date())
  const problem = isConnectionProblem(connection.status)

  return (
    <Card className="gap-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{name}</h2>
        <Badge
          variant="outline"
          className={
            problem
              ? 'border-destructive/50 text-destructive'
              : revoked
                ? 'text-muted-foreground'
                : undefined
          }
        >
          {connectionStatusLabel(connection.status)}
        </Badge>
      </div>

      <div className="flex flex-col gap-1 text-sm">
        {revoked && (
          <p className="text-muted-foreground">
            Os dados importados continuam no app.
          </p>
        )}
        {consent && (
          <p className="flex items-center gap-1">
            {consent.tone !== 'ok' && (
              <TriangleAlert className="text-destructive size-4" aria-hidden />
            )}
            <span
              className={
                consent.tone === 'ok'
                  ? 'text-muted-foreground'
                  : 'text-destructive'
              }
            >
              {consent.text}
            </span>
          </p>
        )}
        <p className="text-muted-foreground">
          {connection.lastSyncedAt
            ? `Última sincronização: ${saoPauloDateTime.format(new Date(connection.lastSyncedAt))}`
            : 'Ainda não sincronizada'}
        </p>
        {connection.lastError && (
          <p className="text-destructive break-words">
            <span>Último erro:</span> <span>{connection.lastError}</span>
          </p>
        )}
      </div>

      <ConnectionAccounts connection={connection} />

      <div className="flex flex-wrap gap-2">
        {!revoked && (
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={sync.isPending}
              aria-label={`Sincronizar ${name}`}
              onClick={() => sync.mutate(connection.id)}
            >
              <RefreshCw
                className={sync.isPending ? 'animate-spin' : ''}
                aria-hidden
              />
              Sincronizar
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={renewing}
              aria-label={`Renovar autorização de ${name}`}
              onClick={() => onRenew(connection)}
            >
              <KeyRound aria-hidden />
              Renovar autorização
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label={`Revogar acesso de ${name}`}
              onClick={() => onRevoke(connection)}
            >
              <Unplug aria-hidden />
              Revogar acesso
            </Button>
          </>
        )}
        <Button
          variant="outline"
          size="sm"
          className="text-destructive"
          aria-label={`Excluir dados de ${name}`}
          onClick={() => onDelete(connection)}
        >
          <Trash2 aria-hidden />
          Excluir dados
        </Button>
      </div>
    </Card>
  )
}
