import { formatBRL, variationText } from '@myfinances/core'
import { CategoryIcon } from '@/components/statement/category-icon'
import { Card } from '@/components/ui/card'
import type { ComparedCategory } from '@/http/reports'

/** As maiores categorias do mês com a variação contra o anterior; "Ver todas" desce para a tabela. */
export function TopCategories({
  categories,
  previousMonth,
}: {
  categories: ComparedCategory[]
  previousMonth: string | null
}) {
  return (
    <Card
      role="region"
      aria-labelledby="top-categories-title"
      className="gap-3 px-6"
    >
      <div className="flex items-center justify-between">
        <h2 id="top-categories-title" className="font-semibold">
          Principais categorias
        </h2>
        <a href="#para-onde-foi" className="text-sm underline">
          Ver todas
        </a>
      </div>
      {categories.length === 0 ? (
        <p className="text-muted-foreground text-sm">Sem gastos neste mês.</p>
      ) : (
        <ul className="divide-y">
          {categories.map((c) => {
            const variation = previousMonth
              ? variationText(c.totalCents, c.previousCents, previousMonth)
              : null
            return (
              <li
                key={c.category ?? 'none'}
                className="flex items-center gap-3 py-2"
              >
                <span className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-md">
                  <CategoryIcon
                    category={c.category}
                    className="text-muted-foreground size-4"
                  />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {c.category ?? 'Sem categoria'}
                </span>
                <span className="flex flex-col items-end">
                  <span className="text-sm font-semibold tabular-nums">
                    {formatBRL(c.totalCents)}
                  </span>
                  {variation && (
                    <span className="text-muted-foreground text-xs">
                      {variation}
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
