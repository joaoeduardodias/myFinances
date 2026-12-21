import { useHideValues } from '@/components/hide-values'
import { Card } from '@/components/ui/card'
import type { Dashboard } from '@/http/dashboard'

const label = 'text-muted-foreground text-xs font-medium'

function Row({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <dt>{name}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  )
}

export function MonthLeftCard({ data }: { data: Dashboard }) {
  const { money } = useHideValues()
  const left = data.monthLeft

  return (
    <Card
      role="region"
      aria-labelledby="month-left-title"
      className="gap-4 px-6 py-5"
    >
      <h2 id="month-left-title" className={label}>
        Sobra do mês
      </h2>
      <p
        className={`text-4xl font-semibold tabular-nums${
          left.totalCents < 0 ? ' text-destructive' : ''
        }`}
      >
        {money(left.totalCents)}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="bg-muted/40 flex flex-col gap-2 rounded-lg px-4 py-3">
          <h3 className={label}>Tem</h3>
          <dl className="flex flex-col gap-1">
            <Row name="Contas e Carteira" value={money(left.cashCents)} />
            <Row name="Investimentos" value={money(left.investmentsCents)} />
          </dl>
        </div>
        <div className="bg-muted/40 flex flex-col gap-2 rounded-lg px-4 py-3">
          <h3 className={label}>Falta</h3>
          <dl className="flex flex-col gap-1">
            <Row name="Faturas" value={money(left.cardBillsCents)} />
            <Row
              name={`Contas do mês (${left.billsCount})`}
              value={money(left.billsCents)}
            />
          </dl>
        </div>
      </div>
    </Card>
  )
}
