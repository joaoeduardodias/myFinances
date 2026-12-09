import { formatDate, type Sort, transactionActions } from '@myfinances/core'
import { Trash2 } from 'lucide-react'

import { useHideValues } from '@/components/hide-values'
import { NativeSelect } from '@/components/native-select'
import { SortableHead } from '@/components/sortable-head'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { Transaction, TransactionSortColumn } from '@/http/transactions'

import { originLabel, TransactionBadges } from './transaction-badges'
import { amountClass, transferRoute } from './transaction-display'

interface StatementTableProps {
  transactions: Transaction[]
  categoryNames: string[]
  sort: Sort<TransactionSortColumn>
  onSort: (column: TransactionSortColumn) => void
  onCategoryChange: (id: string, category: string) => void
  onToggleTransfer: (transaction: Transaction) => void
  onDelete: (transaction: Transaction) => void
  onOpen: (transaction: Transaction) => void
}

export function StatementTable({
  transactions,
  categoryNames,
  sort,
  onSort,
  onCategoryChange,
  onToggleTransfer,
  onDelete,
  onOpen,
}: StatementTableProps) {
  const { money } = useHideValues()
  return (
    <div className="rounded-lg border">
      {/* Fixed widths: reordering swaps the rows and, with automatic layout,
          the columns would change size. The description takes the rest. */}
      <Table className="min-w-3xl table-fixed">
        <TableHeader>
          <TableRow>
            <SortableHead
              column="date"
              sort={sort}
              onSort={onSort}
              className="w-28"
            >
              Data
            </SortableHead>
            <SortableHead column="description" sort={sort} onSort={onSort}>
              Descrição
            </SortableHead>
            <SortableHead
              column="account"
              sort={sort}
              onSort={onSort}
              className="hidden w-40 md:table-cell"
            >
              Conta
            </SortableHead>
            <TableHead className="hidden w-32 md:table-cell">Origem</TableHead>
            <SortableHead
              column="category"
              sort={sort}
              onSort={onSort}
              className="w-40"
            >
              Categoria
            </SortableHead>
            <SortableHead
              column="amount"
              sort={sort}
              onSort={onSort}
              className="w-32 text-right"
            >
              Valor
            </SortableHead>
            <TableHead className="w-44">
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transactions.map((t) => (
            <TableRow
              key={t.id}
              className="cursor-pointer"
              onClick={() => onOpen(t)}
            >
              <TableCell className="tabular-nums">
                {formatDate(t.date)}
              </TableCell>
              <TableCell className="whitespace-normal break-words">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onOpen(t)
                  }}
                  className="focus-visible:ring-ring/50 rounded-sm text-left focus-visible:ring-[3px] focus-visible:outline-none"
                >
                  {t.isTransfer ? (
                    <span className="flex flex-col">
                      <span>Transferência entre contas</span>
                      <span className="text-muted-foreground text-xs">
                        {transferRoute(t)}
                      </span>
                    </span>
                  ) : (
                    <>
                      <span>{t.description}</span>
                      <span className="block text-muted-foreground text-xs md:hidden">
                        {t.account.name}
                      </span>
                    </>
                  )}
                </button>
                <div className="mt-1 flex flex-wrap gap-1 empty:hidden">
                  <TransactionBadges transaction={t} />
                </div>
              </TableCell>
              <TableCell className="hidden truncate md:table-cell">
                {t.account.name}
              </TableCell>
              <TableCell className="hidden text-muted-foreground text-xs md:table-cell">
                {originLabel(t.source)}
              </TableCell>
              <TableCell onClick={(e) => e.stopPropagation()}>
                {t.isTransfer ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <NativeSelect
                    aria-label={`Categoria de ${t.description}`}
                    value={t.category ?? ''}
                    onChange={(e) => onCategoryChange(t.id, e.target.value)}
                  >
                    {!t.category && (
                      <option value="" disabled>
                        Sem categoria
                      </option>
                    )}
                    {t.category && !categoryNames.includes(t.category) && (
                      <option value={t.category}>{t.category}</option>
                    )}
                    {categoryNames.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <span className={amountClass(t)}>{money(t.amountCents)}</span>
              </TableCell>
              <TableCell onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-end gap-1">
                  {transactionActions(t).transfer && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`${
                        t.isTransfer
                          ? 'Desfazer transferência'
                          : 'Marcar como transferência'
                      }: ${t.description}`}
                      onClick={() => onToggleTransfer(t)}
                    >
                      {t.isTransfer ? 'Desfazer' : 'Transferência'}
                    </Button>
                  )}
                  {t.source === 'MANUAL' && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Excluir: ${t.description}`}
                      onClick={() => onDelete(t)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
