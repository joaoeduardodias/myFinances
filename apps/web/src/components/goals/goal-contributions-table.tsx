import {
  formatBRL,
  formatDate,
  getApiErrorMessage,
  type Sort,
  sortRows,
  toggleSort,
} from '@myfinances/core'
import type { GoalContribution } from '@myfinances/core/http/goals'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { SortableHead } from '@/components/sortable-head'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { deleteContribution } from '@/http/goals'

import { invalidateGoals } from './goal-utils'

type Column = 'date' | 'kind' | 'amount' | 'note'

const KIND_LABELS = { DEPOSIT: 'Aporte', WITHDRAWAL: 'Resgate' } as const

function columnValue(row: GoalContribution, column: Column) {
  if (column === 'amount') return row.amountCents
  if (column === 'kind') return KIND_LABELS[row.kind]
  return row[column]
}

export function GoalContributionsTable({
  goalId,
  contributions,
}: {
  goalId: string
  contributions: GoalContribution[]
}) {
  const queryClient = useQueryClient()
  const [sort, setSort] = useState<Sort<Column>>({
    column: 'date',
    order: 'desc',
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteContribution(goalId, id),
    onSuccess: async () => {
      await invalidateGoals(queryClient)
      toast.success('Lançamento apagado.')
    },
    onError: async (error) =>
      toast.error(await getApiErrorMessage(error, 'Não foi possível apagar.')),
  })
  const rows = sortRows(contributions, sort, columnValue)

  return (
    <Card className="gap-3 px-6 py-5">
      <h2 className="font-semibold">Aportes e resgates</h2>
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nenhum aporte lançado ainda.
        </p>
      ) : (
        <Table aria-label="Aportes">
          <TableHeader>
            <TableRow>
              <SortableHead
                column="date"
                sort={sort}
                onSort={(c) => setSort(toggleSort(sort, c))}
              >
                Data
              </SortableHead>
              <SortableHead
                column="kind"
                sort={sort}
                onSort={(c) => setSort(toggleSort(sort, c))}
              >
                Tipo
              </SortableHead>
              <SortableHead
                column="amount"
                sort={sort}
                onSort={(c) => setSort(toggleSort(sort, c))}
                className="text-right"
              >
                Valor
              </SortableHead>
              <SortableHead
                column="note"
                sort={sort}
                onSort={(c) => setSort(toggleSort(sort, c))}
              >
                Observação
              </SortableHead>
              <TableHead>
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{formatDate(row.date)}</TableCell>
                <TableCell>{KIND_LABELS[row.kind]}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatBRL(row.amountCents)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.note ?? ''}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Apagar lançamento de ${formatDate(row.date)}`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(row.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  )
}
