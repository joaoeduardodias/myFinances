import {
  dashboardQuery,
  formatTimeAgo,
  getApiErrorMessage,
  parseStatementFilters,
  type StatementFilters,
  todayInSaoPaulo,
  transactionsQueryKey,
} from '@myfinances/core'
import { listConnections } from '@myfinances/core/http/connections'
import {
  listCategories,
  listTransactions,
  type Transaction,
} from '@myfinances/core/http/transactions'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

import { HideValuesToggle } from '@/components/hide-values'
import { SubmitButton } from '@/components/submit-button'
import { exportStatement, SharingUnavailableError } from './export-statement'
import { ManualTransactionSheet } from './manual-transaction-sheet'
import { PeriodPicker } from './period-picker'
import { ReviewCard } from './review-sheet'
import { StatementDayList } from './statement-day-list'
import { StatementFiltersBar } from './statement-filters'
import { StatementSummary } from './statement-summary'
import { TransactionSheet } from './transaction-sheet'

const EXPORT_FAILED_MESSAGE =
  'Não foi possível exportar o extrato. Tente novamente.'

type RouteParams = Record<string, string | string[] | undefined>

/**
 * Route params as the filter parser reads them. Expo Router joins an array
 * param with commas (Home sends several account ids that way), so
 * `accountId` is split back into one entry per account.
 */
export function routeParamsToSearchParams(params: RouteParams) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    const values = Array.isArray(value) ? value : [value]
    for (const item of values) {
      if (item === undefined) continue
      if (key === 'accountId') {
        for (const id of item.split(',')) if (id) search.append(key, id)
      } else {
        search.append(key, item)
      }
    }
  }
  return search
}

function latestSync(connections: { lastSyncedAt: string | null }[]) {
  const dates = connections.flatMap((c) =>
    c.lastSyncedAt ? [c.lastSyncedAt] : [],
  )
  return dates.sort().at(-1) ?? null
}

export function StatementScreen() {
  const queryClient = useQueryClient()
  const params = useLocalSearchParams<RouteParams>()
  const today = todayInSaoPaulo()
  const routeKey = routeParamsToSearchParams(params).toString()
  const [filters, setFilters] = useState<StatementFilters>(() =>
    parseStatementFilters(routeParamsToSearchParams(params), today),
  )
  const [refreshing, setRefreshing] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Transaction | null>(null)
  const [creating, setCreating] = useState(false)

  // The tab stays mounted: a new jump from Home (other accounts) must apply.
  const appliedRoute = useRef(routeKey)
  useEffect(() => {
    if (appliedRoute.current === routeKey) return
    appliedRoute.current = routeKey
    setFilters(
      parseStatementFilters(new URLSearchParams(routeKey), todayInSaoPaulo()),
    )
  }, [routeKey])

  const applyFilters = useCallback(
    (next: StatementFilters) => setFilters({ ...next, page: 1 }),
    [],
  )

  const dashboard = useQuery(dashboardQuery())
  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: listConnections,
  })
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
  })
  const list = useInfiniteQuery({
    // Every filter change is a new key, so it restarts at page 1 with no old items.
    queryKey: transactionsQueryKey({ ...filters, page: 1 }),
    queryFn: ({ pageParam }) =>
      listTransactions({ ...filters, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page < last.totalPages ? last.page + 1 : undefined,
  })

  const exportCsv = useMutation({
    mutationFn: () => exportStatement(filters),
    onMutate: () => setExportError(null),
    onError: async (error) => {
      console.warn('Failed to export the statement', error)
      setExportError(
        error instanceof SharingUnavailableError
          ? error.message
          : await getApiErrorMessage(error, EXPORT_FAILED_MESSAGE),
      )
    },
  })

  const pages = list.data?.pages
  const transactions = useMemo(
    () => pages?.flatMap((page) => page.transactions) ?? [],
    [pages],
  )
  // A day can span two pages; both carry the same net, the newer page wins.
  const netByDay = useMemo(() => {
    const nets = new Map<string, number>()
    for (const page of pages ?? []) {
      for (const day of page.days) nets.set(day.date, day.netCents)
    }
    return nets
  }, [pages])
  const totals = pages?.[0]?.totals
  const total = pages?.[0]?.total ?? 0
  const syncedAt = latestSync(connections.data ?? [])

  async function refresh() {
    setRefreshing(true)
    try {
      await Promise.all([
        list.refetch(),
        queryClient.refetchQueries({ queryKey: ['dashboard'] }),
        queryClient.refetchQueries({ queryKey: ['connections'] }),
      ])
    } finally {
      setRefreshing(false)
    }
  }

  function loadNextPage() {
    if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage()
  }

  let empty: ReactElement
  if (list.isPending) {
    empty = (
      <View className="items-center gap-3 py-8">
        <ActivityIndicator />
        <Text className="font-label text-base text-muted-foreground">
          Carregando o extrato…
        </Text>
      </View>
    )
  } else if (list.isError) {
    empty = (
      <View className="gap-4 py-8">
        <Text
          accessibilityRole="alert"
          className="text-center font-label text-base text-foreground"
        >
          Não foi possível carregar as transações.
        </Text>
        <SubmitButton label="Tentar de novo" onPress={() => list.refetch()} />
      </View>
    )
  } else {
    empty = (
      <Text className="py-8 text-center font-label text-base text-muted-foreground">
        Nenhuma transação neste período.
      </Text>
    )
  }

  const header = (
    <View className="gap-4 pb-2">
      <View className="flex-row items-center justify-between pt-12">
        <Text
          accessibilityRole="header"
          className="font-display text-2xl text-foreground"
        >
          Extrato
        </Text>
        <View className="flex-row items-center gap-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exportar"
            accessibilityState={{
              disabled: exportCsv.isPending,
              busy: exportCsv.isPending,
            }}
            disabled={exportCsv.isPending}
            onPress={() => exportCsv.mutate()}
            className="min-h-11 justify-center px-2 disabled:opacity-60"
          >
            <Text className="font-label-strong text-sm text-primary">
              Exportar
            </Text>
          </Pressable>
          <HideValuesToggle />
        </View>
      </View>
      {exportError ? (
        <Text
          accessibilityRole="alert"
          className="font-label text-sm text-destructive"
        >
          {exportError}
        </Text>
      ) : null}
      <PeriodPicker filters={filters} onChange={applyFilters} />
      {syncedAt ? (
        <Text className="font-label text-xs text-muted-foreground">
          {`Atualizado via Pluggy ${formatTimeAgo(syncedAt, new Date())}`}
        </Text>
      ) : null}
      <ReviewCard />
      {totals ? <StatementSummary totals={totals} /> : null}
      <StatementFiltersBar
        filters={filters}
        onChange={applyFilters}
        dashboard={dashboard.data}
        categoryNames={categories.data ?? []}
      />
    </View>
  )

  const allLoaded = list.data !== undefined && !list.hasNextPage
  const footer =
    transactions.length > 0 || list.isFetchingNextPage ? (
      <View className="items-center gap-1 py-4">
        {list.isFetchingNextPage ? <ActivityIndicator /> : null}
        {allLoaded && transactions.length > 0 ? (
          <Text className="font-label text-xs text-muted-foreground">
            {`Todas as ${total} transações do período`}
          </Text>
        ) : null}
      </View>
    ) : null

  return (
    <View className="flex-1 bg-background">
      <StatementDayList
        transactions={transactions}
        netByDay={netByDay}
        today={today}
        header={header}
        footer={footer}
        empty={empty}
        refreshing={refreshing}
        onRefresh={refresh}
        onEndReached={loadNextPage}
        onPressTransaction={setSelected}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Novo lançamento"
        onPress={() => setCreating(true)}
        className="absolute right-6 bottom-6 min-h-14 justify-center rounded-full bg-primary px-6 shadow-lg active:opacity-80"
      >
        <Text className="font-label-strong text-base text-primary-foreground">
          Novo lançamento
        </Text>
      </Pressable>
      <TransactionSheet
        transaction={selected}
        onClose={() => setSelected(null)}
      />
      <ManualTransactionSheet
        visible={creating}
        onClose={() => setCreating(false)}
      />
    </View>
  )
}
