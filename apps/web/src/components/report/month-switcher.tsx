import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

const longMonth = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** 'YYYY-MM' em "outubro de 2026". */
function monthLabel(month: string) {
  const [year, number] = month.split('-').map(Number)
  return longMonth.format(new Date(Date.UTC(year, number - 1, 1)))
}

/** Setas pelos meses da janela (`months`, mais antigo primeiro). */
export function MonthSwitcher({
  months,
  month,
  partial,
  onChange,
}: {
  months: string[]
  month: string
  partial: boolean
  onChange: (month: string) => void
}) {
  const index = months.indexOf(month)
  const previous = index > 0 ? months[index - 1] : null
  const next =
    index >= 0 && index < months.length - 1 ? months[index + 1] : null

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Mês anterior"
        disabled={previous === null}
        onClick={() => previous && onChange(previous)}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <span className="min-w-40 text-center font-medium capitalize">
        {monthLabel(month)}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Próximo mês"
        disabled={next === null}
        onClick={() => next && onChange(next)}
      >
        <ChevronRight aria-hidden />
      </Button>
      {partial && (
        <span className="bg-muted rounded-full px-2 py-0.5 text-xs font-medium">
          Parcial
        </span>
      )}
    </div>
  )
}
