import { useHideValues } from '@/components/hide-values'

interface StatementSummaryProps {
  totals: { incomeCents: number; expenseCents: number; netCents: number }
}

export function StatementSummary({ totals }: StatementSummaryProps) {
  const { money } = useHideValues()
  const items = [
    { label: 'Entradas', cents: totals.incomeCents, className: 'text-income' },
    {
      label: 'Saídas',
      cents: totals.expenseCents,
      className: 'text-destructive',
    },
    { label: 'Líquido no filtro', cents: totals.netCents, className: '' },
  ]
  return (
    <section
      aria-label="Resumo do período"
      className="grid grid-cols-3 gap-2 sm:gap-3"
    >
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">{item.label}</p>
          <p
            className={`text-sm font-semibold tabular-nums sm:text-base ${item.className}`}
          >
            {money(item.cents)}
          </p>
        </div>
      ))}
    </section>
  )
}
