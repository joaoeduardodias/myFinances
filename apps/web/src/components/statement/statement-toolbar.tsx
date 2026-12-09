import {
  getApiErrorMessage,
  type StatementFilters,
  shiftMonth,
} from '@myfinances/core'
import { useMutation } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { exportTransactions } from '@/http/transactions'

import { downloadFile } from './download-file'

const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

function formatBrDate(date: string) {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

interface StatementToolbarProps {
  filters: StatementFilters
  onChange: (next: StatementFilters) => void
}

export function StatementToolbar({ filters, onChange }: StatementToolbarProps) {
  const month = shiftMonth(filters, 0)
  const isWholeMonth = month.from === filters.from && month.to === filters.to
  const [customOpen, setCustomOpen] = useState(!isWholeMonth)

  const [year, monthNumber] = filters.from.split('-').map(Number)
  const label = isWholeMonth
    ? `${MONTH_NAMES[monthNumber - 1]} de ${year}`
    : `${formatBrDate(filters.from)} a ${formatBrDate(filters.to)}`

  const exportCsv = useMutation({
    mutationFn: () => exportTransactions(filters),
    onSuccess: ({ fileName, bytes }) =>
      downloadFile(fileName, bytes, 'text/csv;charset=utf-8'),
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'Não foi possível exportar o extrato. Tente novamente.',
        ),
      ),
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Mês anterior"
            onClick={() => onChange(shiftMonth(filters, -1))}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium capitalize">
            {label}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Próximo mês"
            onClick={() => onChange(shiftMonth(filters, 1))}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={customOpen}
            onClick={() => setCustomOpen((open) => !open)}
          >
            Período livre
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={exportCsv.isPending}
            onClick={() => exportCsv.mutate()}
          >
            <Download aria-hidden />
            Exportar
          </Button>
        </div>
      </div>
      {customOpen && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="filter-from">De</Label>
            <Input
              id="filter-from"
              type="date"
              value={filters.from}
              onChange={(e) =>
                e.target.value &&
                onChange({ ...filters, from: e.target.value, page: 1 })
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="filter-to">Até</Label>
            <Input
              id="filter-to"
              type="date"
              value={filters.to}
              onChange={(e) =>
                e.target.value &&
                onChange({ ...filters, to: e.target.value, page: 1 })
              }
            />
          </div>
        </div>
      )}
    </div>
  )
}
