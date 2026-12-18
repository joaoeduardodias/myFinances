import { getApiErrorMessage, getErrorStatus } from '@myfinances/core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { PluggyConnect } from 'react-pluggy-connect'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'

import { AddConnectionCard } from '@/components/connections/add-connection-card'
import { ConnectionCard } from '@/components/connections/connection-card'
import { ConnectionsSummary } from '@/components/connections/connections-summary'
import {
  SyncCompleteDialog,
  type SyncCompleteMode,
} from '@/components/connections/sync-complete-dialog'
import { TransparencyCard } from '@/components/connections/transparency-card'
import { useInvalidateConnections } from '@/components/connections/use-invalidate-connections'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  type Connection,
  type ConnectToken,
  createConnection,
  createConnectToken,
  deleteConnection,
  listConnections,
  revokeConnection,
  syncConnection,
} from '@/http/connections'

const WIDGET_ERROR = 'Não foi possível abrir o Meu Pluggy. Tente novamente.'

/** O widget abre para conectar um banco novo ou para renovar uma conexão. */
type Widget = { token: ConnectToken; renewing: Connection | null }

type Confirm = { kind: 'revoke' | 'delete'; connection: Connection }

export function Connections() {
  const invalidate = useInvalidateConnections()
  const [widget, setWidget] = useState<Widget | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [done, setDone] = useState<{
    connection: Connection
    mode: SyncCompleteMode
  } | null>(null)

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['connections'],
    queryFn: listConnections,
  })

  const openWidget = useMutation({
    mutationFn: (renewing: Connection | null) =>
      createConnectToken(renewing?.id).then((token) => ({ token, renewing })),
    onSuccess: setWidget,
    onError: async (error, renewing) => {
      const message = await getApiErrorMessage(error, WIDGET_ERROR)
      if (renewing) toast.error(message)
      else setAddError(message)
    },
  })

  const create = useMutation({
    mutationFn: (itemId: string) => createConnection(itemId),
    onSuccess: async (connection) => {
      setDone({ connection, mode: 'created' })
      await invalidate()
    },
    onError: async (error) =>
      setAddError(
        getErrorStatus(error) === 409
          ? 'Esta conexão já está cadastrada'
          : await getApiErrorMessage(
              error,
              'Não foi possível adicionar a conexão. Tente novamente.',
            ),
      ),
  })

  const renew = useMutation({
    mutationFn: (connection: Connection) =>
      syncConnection(connection.id).then(() => connection),
    onSuccess: async (connection) => {
      await invalidate(['notifications'])
      setDone({ connection, mode: 'renewed' })
    },
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'A autorização foi renovada, mas a sincronização falhou. Tente Sincronizar.',
        ),
      ),
  })

  const revoke = useMutation({
    mutationFn: (id: string) => revokeConnection(id),
    onSuccess: () => invalidate(),
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'Não foi possível revogar o acesso. Tente novamente.',
        ),
      ),
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteConnection(id),
    onSuccess: () => invalidate(),
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'Não foi possível excluir a conexão. Tente novamente.',
        ),
      ),
  })

  function connectNew() {
    setAddError(null)
    setDone(null)
    openWidget.mutate(null)
  }

  // Coming from the onboarding diagnosis: open Meu Pluggy once and drop the
  // param, so a reload or going back does not open it again.
  const [searchParams, setSearchParams] = useSearchParams()
  const connectRequested = searchParams.get('conectar') === '1'
  const opened = useRef(false)
  useEffect(() => {
    if (!connectRequested || opened.current) return
    opened.current = true
    setSearchParams({}, { replace: true })
    setAddError(null)
    openWidget.mutate(null)
  }, [connectRequested, setSearchParams, openWidget])

  // Ao renovar, a conexão já existe: só sincroniza o mesmo item.
  function onWidgetSuccess(itemId: string) {
    const renewing = widget?.renewing ?? null
    setWidget(null)
    if (renewing) renew.mutate(renewing)
    else create.mutate(itemId)
  }

  // O painel mostra a versão da lista (já recarregada) quando ela existe.
  const doneConnection =
    done && (data?.find((c) => c.id === done.connection.id) ?? done.connection)

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Conexões</h1>
        <p className="text-muted-foreground text-sm">
          Open Finance pelo Meu Pluggy, só leitura.
        </p>
      </div>

      {isPending && <Skeleton className="h-32" aria-busy="true" />}
      {isError && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-lg border p-4"
        >
          <p className="text-sm">Não foi possível carregar as conexões.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {data && data.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Nenhuma conexão cadastrada.
        </p>
      )}
      {data && data.length > 0 && (
        <>
          <ConnectionsSummary connections={data} />
          {data.map((connection) => (
            <ConnectionCard
              key={connection.id}
              connection={connection}
              renewing={openWidget.isPending || renew.isPending}
              onRenew={(c) => openWidget.mutate(c)}
              onRevoke={(c) => setConfirm({ kind: 'revoke', connection: c })}
              onDelete={(c) => setConfirm({ kind: 'delete', connection: c })}
            />
          ))}
        </>
      )}

      <AddConnectionCard
        busy={openWidget.isPending || create.isPending}
        error={addError}
        onConnect={connectNew}
        onAddItem={(itemId) => {
          setAddError(null)
          return create.mutateAsync(itemId)
        }}
      />

      <TransparencyCard />

      {widget && (
        <PluggyConnect
          connectToken={widget.token.accessToken}
          connectorIds={[widget.token.connectorId]}
          selectedConnectorId={widget.token.connectorId}
          updateItem={widget.token.itemId}
          onSuccess={({ item }) => onWidgetSuccess(item.id)}
          onClose={() => setWidget(null)}
          onLoadError={() => {
            setWidget(null)
            toast.error(WIDGET_ERROR)
          }}
        />
      )}

      <SyncCompleteDialog
        connection={doneConnection}
        mode={done?.mode ?? 'created'}
        onClose={() => setDone(null)}
        onConnectAnother={connectNew}
      />

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <AlertDialogContent>
          {confirm?.kind === 'revoke' ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{`Revogar o acesso a ${confirm.connection.connectorName}?`}</AlertDialogTitle>
                <AlertDialogDescription>
                  O app deixa de receber dados deste banco. O que já foi
                  importado continua no app.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => revoke.mutate(confirm.connection.id)}
                >
                  Revogar acesso
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{`Excluir dados de ${confirm?.connection.connectorName ?? 'conexão'}?`}</AlertDialogTitle>
                <AlertDialogDescription>
                  Isto apaga as contas deste banco, todas as transações delas,
                  as faturas do cartão e as recorrentes dessas contas. Esta ação
                  não pode ser desfeita.
                  {confirm && confirm.connection.status !== 'REVOKED'
                    ? ' O acesso na Pluggy também é revogado.'
                    : ''}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() =>
                    confirm && remove.mutate(confirm.connection.id)
                  }
                >
                  Excluir dados
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
