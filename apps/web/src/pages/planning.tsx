import {
  formatBRL,
  getApiErrorMessage,
  parseReaisToCents,
  planningSummary,
  type Sort,
  sortRows,
  toggleSort,
} from '@myfinances/core'
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DueTimeline } from '@/components/planning/due-timeline'
import { LimitUsage } from '@/components/planning/limit-usage'
import { PlanningSummary } from '@/components/planning/planning-summary'
import { ReserveCard } from '@/components/planning/reserve-card'
import { SortableHead } from '@/components/sortable-head'
import { CategoryIcon } from '@/components/statement/category-icon'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { getDashboard } from '@/http/dashboard'
import {
  type CategoryLimit,
  declineCategoryLimit,
  getCategoryLimits,
  setCategoryLimit,
} from '@/http/limits'

type Column = 'category' | 'spent' | 'limit' | 'usage' | 'proposal'

/** A parte "Tetos" da nota do relatório usa os tetos ativos. */
function invalidateLimits(queryClient: QueryClient) {
  return Promise.all(
    ['category-limits', 'reports'].map((key) =>
      queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  )
}

function usage(l: CategoryLimit) {
  return l.status === 'ACTIVE' && l.limitCents
    ? l.spentCents / l.limitCents
    : null
}

function sortValue(l: CategoryLimit, column: Column) {
  switch (column) {
    case 'category':
      return l.category
    case 'spent':
      return l.spentCents
    case 'limit':
      return l.status === 'ACTIVE' ? l.limitCents : null
    case 'usage':
      return usage(l)
    case 'proposal':
      return l.proposedCents
  }
}

function LimitDialog({
  limit,
  onOpenChange,
}: {
  limit: CategoryLimit | null
  onOpenChange: (open: boolean) => void
}) {
  const [value, setValue] = useState(() => {
    const initial = limit?.limitCents ?? limit?.proposedCents ?? null
    return initial === null ? '' : (initial / 100).toFixed(2).replace('.', ',')
  })
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (cents: number) =>
      setCategoryLimit(limit?.category ?? '', cents),
    onSuccess: async () => {
      await invalidateLimits(queryClient)
      onOpenChange(false)
    },
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'Não foi possível salvar o limite. Tente novamente.',
        ),
      ),
  })
  const cents = parseReaisToCents(value)

  return (
    <Dialog open={limit !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{`Limite de ${limit?.category ?? ''}`}</DialogTitle>
          <DialogDescription>
            Quanto você quer gastar por mês nesta categoria.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (cents !== null) save.mutate(cents)
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="limit-value">Limite (R$)</Label>
            <Input
              id="limit-value"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={cents === null || save.isPending}>
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function useSorted(rows: CategoryLimit[]) {
  const [sort, setSort] = useState<Sort<Column> | null>(null)
  const onSort = (column: Column) => setSort((s) => toggleSort(s, column))
  return {
    sort,
    onSort,
    rows: sort ? sortRows(rows, sort, sortValue) : rows,
  }
}

function CategoryCell({ category }: { category: string }) {
  return (
    <TableCell className="font-medium">
      <span className="flex items-center gap-2">
        <CategoryIcon
          category={category}
          className="text-muted-foreground size-4 shrink-0"
        />
        {category}
      </span>
    </TableCell>
  )
}

export function PlanningPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<CategoryLimit | null>(null)

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['category-limits'],
    queryFn: getCategoryLimits,
  })
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard })

  const mutate = useMutation({
    mutationFn: (run: () => Promise<void>) => run(),
    onSuccess: () => invalidateLimits(queryClient),
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'Não foi possível atualizar o limite. Tente novamente.',
        ),
      ),
  })
  const set = (category: string, cents: number) =>
    mutate.mutate(() => setCategoryLimit(category, cents))
  const clear = (category: string) =>
    mutate.mutate(() => declineCategoryLimit(category))

  const limits = data?.limits ?? []
  const active = useSorted(limits.filter((l) => l.status === 'ACTIVE'))
  const suggestions = useSorted(limits.filter((l) => l.status !== 'ACTIVE'))
  const busy = mutate.isPending
  function actions(l: CategoryLimit) {
    const c = l.category
    if (l.status === 'NEW' && l.proposedCents !== null) {
      const proposed = l.proposedCents
      return (
        <>
          <Button
            size="sm"
            aria-label={`Aceitar ${c}`}
            disabled={busy}
            onClick={() => set(c, proposed)}
          >
            Aceitar
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={`Ajustar ${c}`}
            onClick={() => setEditing(l)}
          >
            Ajustar
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={`Recusar ${c}`}
            disabled={busy}
            onClick={() => clear(c)}
          >
            Recusar
          </Button>
        </>
      )
    }
    if (l.status === 'ACTIVE') {
      const current = l.limitCents
      const proposed = l.proposedCents
      return (
        <>
          <Button
            variant="outline"
            size="sm"
            aria-label={`Ajustar ${c}`}
            onClick={() => setEditing(l)}
          >
            Ajustar
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={`Remover ${c}`}
            disabled={busy}
            onClick={() => clear(c)}
          >
            Remover
          </Button>
          {proposed !== null && current !== null && (
            <span className="flex items-center gap-2 text-sm">
              <span>{`Sugestão: ${formatBRL(proposed)}`}</span>
              <Button
                size="sm"
                aria-label={`Usar ${c}`}
                disabled={busy}
                onClick={() => set(c, proposed)}
              >
                Usar
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Manter ${c}`}
                disabled={busy}
                onClick={() => set(c, current)}
              >
                Manter
              </Button>
            </span>
          )}
        </>
      )
    }
    return (
      <>
        {l.status === 'DECLINED' ? (
          <span className="text-muted-foreground text-sm">Sem limite</span>
        ) : (
          <span className="text-muted-foreground text-sm">Sem histórico</span>
        )}
        <Button
          variant="outline"
          size="sm"
          aria-label={`Definir ${c}`}
          onClick={() => setEditing(l)}
        >
          Definir
        </Button>
      </>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-xl font-semibold">Planejamento</h1>

      {isPending && <Skeleton className="h-32" aria-busy="true" />}
      {isError && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-lg border p-4"
        >
          <p className="text-sm">Não foi possível carregar os limites.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}

      {data && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <PlanningSummary
              summary={planningSummary(data)}
              daysElapsed={data.daysElapsed}
              daysInMonth={data.daysInMonth}
            />
            <ReserveCard reserve={data.reserve} />

            <section
              className="flex flex-col gap-2"
              aria-labelledby="active-limits-title"
            >
              <h2 id="active-limits-title" className="font-semibold">
                Tetos por categoria
              </h2>
              {active.rows.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Nenhum teto ativo. Aceite uma sugestão abaixo.
                </p>
              ) : (
                <Table aria-label="Tetos ativos">
                  <TableHeader>
                    <TableRow>
                      <SortableHead
                        column="category"
                        sort={active.sort}
                        onSort={active.onSort}
                      >
                        Categoria
                      </SortableHead>
                      <SortableHead
                        column="spent"
                        sort={active.sort}
                        onSort={active.onSort}
                      >
                        Gasto no mês
                      </SortableHead>
                      <SortableHead
                        column="limit"
                        sort={active.sort}
                        onSort={active.onSort}
                      >
                        Teto
                      </SortableHead>
                      <SortableHead
                        column="usage"
                        sort={active.sort}
                        onSort={active.onSort}
                      >
                        Uso
                      </SortableHead>
                      <th className="w-0">
                        <span className="sr-only">Ações</span>
                      </th>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {active.rows.map((l) => (
                      <TableRow key={l.category}>
                        <CategoryCell category={l.category} />
                        <TableCell>{formatBRL(l.spentCents)}</TableCell>
                        <TableCell>
                          {l.limitCents !== null ? formatBRL(l.limitCents) : ''}
                        </TableCell>
                        <TableCell>
                          {l.limitCents !== null && (
                            <LimitUsage
                              category={l.category}
                              spentCents={l.spentCents}
                              limitCents={l.limitCents}
                              daysElapsed={data.daysElapsed}
                              daysInMonth={data.daysInMonth}
                            />
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {actions(l)}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>

            {suggestions.rows.length > 0 && (
              <section
                className="flex flex-col gap-2"
                aria-labelledby="suggestions-title"
              >
                <h2 id="suggestions-title" className="font-semibold">
                  Sugestões
                </h2>
                <p className="text-muted-foreground text-sm">
                  Teto proposto pela mediana dos últimos 6 meses.
                </p>
                <Table aria-label="Sugestões">
                  <TableHeader>
                    <TableRow>
                      <SortableHead
                        column="category"
                        sort={suggestions.sort}
                        onSort={suggestions.onSort}
                      >
                        Categoria
                      </SortableHead>
                      <SortableHead
                        column="spent"
                        sort={suggestions.sort}
                        onSort={suggestions.onSort}
                      >
                        Gasto no mês
                      </SortableHead>
                      <SortableHead
                        column="proposal"
                        sort={suggestions.sort}
                        onSort={suggestions.onSort}
                      >
                        Proposta
                      </SortableHead>
                      <th className="w-0">
                        <span className="sr-only">Ações</span>
                      </th>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {suggestions.rows.map((l) => (
                      <TableRow key={l.category}>
                        <CategoryCell category={l.category} />
                        <TableCell>{formatBRL(l.spentCents)}</TableCell>
                        <TableCell>
                          {l.proposedCents !== null
                            ? formatBRL(l.proposedCents)
                            : ''}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {actions(l)}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>
            )}
          </div>

          <aside className="flex flex-col gap-4">
            {dashboard.isPending && (
              <Skeleton className="h-48" aria-busy="true" />
            )}
            {dashboard.isError && (
              <div
                role="alert"
                className="flex flex-col items-start gap-3 rounded-lg border p-4"
              >
                <p className="text-sm">
                  Não foi possível carregar o cronograma.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => dashboard.refetch()}
                >
                  Tentar novamente
                </Button>
              </div>
            )}
            {dashboard.data && <DueTimeline dashboard={dashboard.data} />}
          </aside>
        </div>
      )}

      <LimitDialog
        key={editing?.category}
        limit={editing}
        onOpenChange={(open) => !open && setEditing(null)}
      />
    </div>
  )
}
