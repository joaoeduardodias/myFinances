import { debtsSummary, formatBRL, formatRate } from '@myfinances/core'
import { TrendingDown } from 'lucide-react'

import { Card } from '@/components/ui/card'
import type { Debt } from '@/http/holdings'

import { DebtCard } from './debt-card'

const label = 'text-muted-foreground text-xs font-medium'

export function DebtsSummary({ debts }: { debts: Debt[] }) {
  const summary = debtsSummary(debts)
  return (
    <Card
      role="region"
      aria-label="Resumo das dívidas"
      className="gap-4 px-6 py-5"
    >
      <h2 className="flex items-center gap-2 font-semibold">
        <TrendingDown className="text-primary size-4" aria-hidden />
        Dívidas
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="bg-muted/40 flex flex-col gap-1 rounded-lg px-4 py-3">
          <p className={label}>Dívida total</p>
          <p className="text-lg font-semibold tabular-nums">
            {formatBRL(summary.balanceCents)}
          </p>
        </div>
        <div className="bg-muted/40 flex flex-col gap-1 rounded-lg px-4 py-3">
          <p className={label}>Parcelas por mês</p>
          <p className="text-lg font-semibold tabular-nums">
            {formatBRL(summary.monthlyCents)}
          </p>
        </div>
        <div className="bg-muted/40 flex flex-col gap-1 rounded-lg px-4 py-3">
          <p className={label}>Custo médio</p>
          <p className="text-sm font-semibold">
            {summary.annualRate === null || summary.monthlyRate === null
              ? 'Sem CET informado'
              : `${formatRate(summary.monthlyRate)} a.m. (${formatRate(summary.annualRate)} a.a.)`}
          </p>
        </div>
      </div>
      <div className="text-muted-foreground flex flex-col gap-1 text-xs">
        {summary.hasEstimate && (
          <p>Inclui o saldo estimado dos empréstimos lançados à mão.</p>
        )}
        <p>
          Parcelas por mês só somam contratos mensais. Cheque especial fica de
          fora: a Pluggy manda o limite, e o uso já aparece no saldo da conta.
        </p>
      </div>
    </Card>
  )
}

export function DebtList({ debts }: { debts: Debt[] }) {
  return (
    <div className="flex flex-col gap-3">
      {debts.map((debt) => (
        <DebtCard key={debt.id} debt={debt} />
      ))}
    </div>
  )
}
