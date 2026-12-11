import {
  formatBRL,
  formatDate,
  recentImportFilters,
  statementFiltersToParams,
  todayInSaoPaulo,
} from '@myfinances/core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import type { Connection } from '@/http/connections'
import { listTransactions } from '@/http/transactions'

import { ConnectionAccounts } from './connection-accounts'

const LATEST_ROWS = 5

export type SyncCompleteMode = 'created' | 'renewed'

const TITLES: Record<SyncCompleteMode, string> = {
  created: 'Conexão concluída',
  renewed: 'Autorização renovada',
}

function ImportedTransactions({ accountIds }: { accountIds: string[] }) {
  const today = todayInSaoPaulo()
  const filters = recentImportFilters(accountIds, today)
  const imported = useQuery({
    queryKey: ['transactions', 'imported', accountIds],
    queryFn: () => listTransactions(filters),
  })

  if (imported.isPending) return <Skeleton className="h-24" aria-busy="true" />
  if (imported.isError) {
    return (
      <p className="text-muted-foreground text-sm">
        Não foi possível ler os lançamentos agora.
      </p>
    )
  }
  const { total, transactions } = imported.data
  return (
    <div className="flex flex-col gap-2">
      <p className="font-medium">{`${total} ${total === 1 ? 'transação importada' : 'transações importadas'}`}</p>
      {transactions.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {transactions.slice(0, LATEST_ROWS).map((tx) => (
            <li
              key={tx.id}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{tx.description}</span>
                <span className="text-muted-foreground text-xs">
                  {formatDate(tx.date)}
                </span>
              </span>
              <span
                className={`shrink-0 tabular-nums ${tx.amountCents > 0 ? 'text-income' : ''}`}
              >
                {formatBRL(tx.amountCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Button asChild variant="outline" size="sm" className="self-start">
        <Link
          to={`/transacoes?${statementFiltersToParams(filters, today).toString()}`}
        >
          Ver no Extrato
        </Link>
      </Button>
    </div>
  )
}

/** O que chegou da Pluggy depois de conectar ou renovar: contas, saldos e lançamentos. */
export function SyncCompleteDialog({
  connection,
  mode,
  onClose,
  onConnectAnother,
}: {
  connection: Connection | null
  mode: SyncCompleteMode
  onClose: () => void
  onConnectAnother: () => void
}) {
  const accountIds = connection?.accounts.map((a) => a.id) ?? []
  return (
    <Dialog
      open={connection !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{TITLES[mode]}</DialogTitle>
          <DialogDescription>
            {connection
              ? `${connection.connectorName} via Meu Pluggy, só leitura.`
              : ''}
          </DialogDescription>
        </DialogHeader>
        {connection && accountIds.length === 0 && (
          <p className="text-muted-foreground text-sm">
            Nenhuma conta chegou ainda. A Pluggy pode levar alguns minutos;
            depois use Sincronizar.
          </p>
        )}
        {connection && accountIds.length > 0 && (
          <div className="flex flex-col gap-4">
            <ConnectionAccounts connection={connection} />
            <ImportedTransactions accountIds={accountIds} />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onConnectAnother}>
            Conectar outro banco
          </Button>
          <Button onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
