import {
  formatTimeAgo,
  parseStatementFilters,
  type StatementFilters,
  statementFiltersToParams,
  todayInSaoPaulo,
  toggleSort,
  transactionsQueryKey,
} from '@myfinances/core'
import {
  keepPreviousData,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { HideValuesToggle } from '@/components/hide-values'
import { ManualTransactionDialog } from '@/components/manual-transaction-dialog'
import { ReviewCard } from '@/components/statement/review-card'
import { StatementDayList } from '@/components/statement/statement-day-list'
import { StatementFiltersBar } from '@/components/statement/statement-filters'
import { StatementSummary } from '@/components/statement/statement-summary'
import { StatementTable } from '@/components/statement/statement-table'
import { StatementToolbar } from '@/components/statement/statement-toolbar'
import { TransactionDetailDialog } from '@/components/statement/transaction-detail-dialog'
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
import { useIsMobile } from '@/hooks/use-mobile'
import { getTransactionSimilar } from '@/http/analysis'
import { listConnections } from '@/http/connections'
import { getDashboard } from '@/http/dashboard'
import {
  deleteTransaction,
  listCategories,
  listTransactions,
  setTransactionCategory,
  setTransactionTransfer,
  type Transaction,
  type TransactionSortColumn,
} from '@/http/transactions'

function latestSync(connections: { lastSyncedAt: string | null }[]) {
  const dates = connections.flatMap((c) =>
    c.lastSyncedAt ? [c.lastSyncedAt] : [],
  )
  return dates.sort().at(-1) ?? null
}

export function Transactions() {
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [toDelete, setToDelete] = useState<Transaction | null>(null)
  const [selected, setSelected] = useState<Transaction | null>(null)

  const today = todayInSaoPaulo()
  const filters = parseStatementFilters(params, today)
  const isMobile = useIsMobile()

  const applyFilters = useCallback(
    (next: StatementFilters) =>
      setParams(statementFiltersToParams(next, todayInSaoPaulo()), {
        replace: true,
      }),
    [setParams],
  )

  function setSort(column: TransactionSortColumn) {
    applyFilters({
      ...filters,
      sort: toggleSort(filters.sort, column),
      page: 1,
    })
  }

  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard })
  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: listConnections,
  })
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
  })
  const list = useQuery({
    queryKey: transactionsQueryKey(filters),
    queryFn: () => listTransactions(filters),
    // Trocar página ou ordenação mantém a tabela na tela até chegar a nova.
    placeholderData: keepPreviousData,
  })

  function invalidate(...keys: QueryKey[]) {
    return Promise.all(
      keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    )
  }

  const changeCategory = useMutation({
    mutationFn: async (v: {
      id: string
      category: string
      applyToSimilar: boolean
    }) => {
      await setTransactionCategory(v.id, v.category, v.applyToSimilar)
      if (v.applyToSimilar) return 0
      // Só a oferta de aplicar às iguais; a categoria já foi salva.
      return getTransactionSimilar(v.id).then(
        (r) => r.similar,
        () => 0,
      )
    },
    onSuccess: (similar, v) => {
      if (similar > 0) {
        toast(
          `Há outras ${similar} ${similar === 1 ? 'igual' : 'iguais'} (mesmo texto, valor e conta).`,
          {
            action: {
              label: `Aplicar ${similar === 1 ? 'nela' : 'nelas'}`,
              onClick: () =>
                changeCategory.mutate({ ...v, applyToSimilar: true }),
            },
          },
        )
      }
      return invalidate(['transactions'], ['transaction-review'])
    },
    onError: () =>
      toast.error('Não foi possível alterar a categoria. Tente novamente.'),
  })
  const changeTransfer = useMutation({
    mutationFn: (v: { id: string; isTransfer: boolean }) =>
      setTransactionTransfer(v.id, v.isTransfer),
    onSuccess: () =>
      invalidate(['transactions'], ['dashboard'], ['transaction-review']),
    onError: () =>
      toast.error('Não foi possível alterar a transferência. Tente novamente.'),
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteTransaction(id),
    onSuccess: () =>
      invalidate(
        ['transactions'],
        ['dashboard'],
        ['accounts'],
        ['transaction-review'],
      ),
    onError: () =>
      toast.error('Não foi possível excluir o lançamento. Tente novamente.'),
  })

  const categoryNames = categories.data ?? []

  const syncedAt = latestSync(connections.data ?? [])
  const data = list.data
  const isLastPage = data !== undefined && data.page >= data.totalPages

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Extrato</h1>
        <div className="flex items-center gap-1">
          <HideValuesToggle />
          <ManualTransactionDialog />
        </div>
      </div>

      <ReviewCard />
      <StatementToolbar filters={filters} onChange={applyFilters} />
      {syncedAt && (
        <p className="text-muted-foreground text-xs">
          {`Atualizado via Pluggy ${formatTimeAgo(syncedAt, new Date())}`}
        </p>
      )}
      {data && <StatementSummary totals={data.totals} />}
      <StatementFiltersBar
        filters={filters}
        onChange={applyFilters}
        dashboard={dashboard.data}
        categoryNames={categoryNames}
      />

      {list.isPending && <Skeleton className="h-64" aria-busy="true" />}
      {list.isError && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-lg border p-4"
        >
          <p className="text-sm">Não foi possível carregar as transações.</p>
          <Button variant="outline" size="sm" onClick={() => list.refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {data && data.transactions.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Nenhuma transação neste período.
        </p>
      )}
      {data && data.transactions.length > 0 && (
        <>
          {isMobile ? (
            <StatementDayList
              transactions={data.transactions}
              days={data.days}
              today={today}
              onDelete={setToDelete}
              onOpen={setSelected}
            />
          ) : (
            <StatementTable
              transactions={data.transactions}
              categoryNames={categoryNames}
              sort={filters.sort}
              onSort={setSort}
              onCategoryChange={(id, category) =>
                changeCategory.mutate({ id, category, applyToSimilar: false })
              }
              onToggleTransfer={(t) =>
                changeTransfer.mutate({ id: t.id, isTransfer: !t.isTransfer })
              }
              onDelete={setToDelete}
              onOpen={setSelected}
            />
          )}

          <nav
            aria-label="Paginação"
            className="flex items-center justify-between gap-3"
          >
            <Button
              variant="outline"
              size="sm"
              disabled={data.page <= 1}
              onClick={() => applyFilters({ ...filters, page: data.page - 1 })}
            >
              Anterior
            </Button>
            <span className="text-muted-foreground text-sm">
              {`Página ${data.page} de ${data.totalPages}`}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={isLastPage}
              onClick={() => applyFilters({ ...filters, page: data.page + 1 })}
            >
              Próxima
            </Button>
          </nav>
        </>
      )}
      {data && isLastPage && data.transactions.length > 0 && (
        <footer className="text-muted-foreground text-center text-xs">
          <p>{`Todas as ${data.total} transações do período`}</p>
        </footer>
      )}
      <TransactionDetailDialog
        transaction={selected}
        onClose={() => setSelected(null)}
      />
      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {`"${toDelete?.description ?? ''}" será removido. Esta ação não pode ser desfeita.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => toDelete && remove.mutate(toDelete.id)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
