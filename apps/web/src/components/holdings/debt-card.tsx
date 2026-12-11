import {
  annualToMonthlyRate,
  formatBRL,
  formatRate,
  formatShortMonth,
} from '@myfinances/core'

import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import type { Debt } from '@/http/holdings'

/** "12,00% a.a. (0,95% a.m.)": o CET é ao ano; ao mês é como o João compara. */
export function annualRateText(annualRate: number): string {
  return `${formatRate(annualRate)} a.a. (${formatRate(annualToMonthlyRate(annualRate))} a.m.)`
}

function originText(debt: Debt): string | null {
  const parts = [
    debt.institution,
    debt.contractedOn
      ? `contratado em ${formatShortMonth(debt.contractedOn)}`
      : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

function progressText(debt: Debt): string | null {
  if (debt.paidInstallments !== null && debt.totalInstallments !== null) {
    return `${debt.paidInstallments} de ${debt.totalInstallments} parcelas`
  }
  if (debt.remainingInstallments !== null) {
    return `Faltam ${debt.remainingInstallments} ${debt.remainingInstallments === 1 ? 'parcela' : 'parcelas'}`
  }
  return null
}

const label = 'text-muted-foreground text-xs'

export function DebtCard({ debt }: { debt: Debt }) {
  const origin = originText(debt)
  const progress = progressText(debt)
  const overdue = debt.overdueInstallments ?? 0

  return (
    <Card role="article" aria-label={debt.name} className="gap-3 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-medium">{debt.name}</h3>
          {origin && <p className={label}>{origin}</p>}
        </div>
        {debt.source === 'MANUAL' && (
          <Badge variant="outline">Lançado à mão</Badge>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 px-4 py-3 text-sm">
        <div>
          <dt className={label}>
            {debt.balanceEstimated ? 'Saldo estimado' : 'Saldo devedor'}
          </dt>
          <dd className="font-semibold tabular-nums">
            {debt.balanceCents === null
              ? 'Desconhecido'
              : formatBRL(debt.balanceCents)}
          </dd>
          {progress && <dd className={label}>{progress}</dd>}
        </div>
        <div className="text-right">
          <dt className={label}>Parcela</dt>
          <dd className="font-semibold tabular-nums">
            {debt.monthlyPaymentCents === null
              ? 'Sem parcela mensal'
              : `${formatBRL(debt.monthlyPaymentCents)} / mês`}
          </dd>
          {debt.endsOn && (
            <dd
              className={label}
            >{`termina em ${formatShortMonth(debt.endsOn)}`}</dd>
          )}
        </div>
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="text-muted-foreground">
          {debt.annualRate === null
            ? 'Sem CET informado'
            : annualRateText(debt.annualRate)}
        </p>
        {overdue > 0 && (
          <p className="text-destructive font-medium">
            {`${overdue} ${overdue === 1 ? 'parcela atrasada' : 'parcelas atrasadas'}`}
          </p>
        )}
      </div>
    </Card>
  )
}
