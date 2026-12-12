import {
  arrivalText,
  formatBRL,
  monthsBetween,
  monthsToTarget,
  parseReaisToCents,
  requiredMonthly,
  viabilityText,
} from '@myfinances/core'

import { Button } from '@/components/ui/button'

/** Live simulation of the form: arrival from the deposit, deposit from the deadline. */
export function GoalSimulator({
  savedCents,
  target,
  monthly,
  deadline,
  annualRate,
  currentMonth,
  freeSurplusCents,
  onUseMonthly,
}: {
  savedCents: number
  target: string
  monthly: string
  deadline: string
  annualRate: number | null
  currentMonth: string
  freeSurplusCents: number | null
  onUseMonthly: (cents: number) => void
}) {
  const targetCents = parseReaisToCents(target)
  const monthlyCents = parseReaisToCents(monthly) ?? 0
  const base = { savedCents, targetCents: targetCents ?? 0, annualRate }
  const arrival = targetCents ? monthsToTarget({ ...base, monthlyCents }) : null
  const needed =
    targetCents && deadline
      ? requiredMonthly({
          ...base,
          months: monthsBetween(currentMonth, deadline),
        })
      : null
  const viability =
    monthlyCents > 0 ? viabilityText(monthlyCents, freeSurplusCents) : null

  return (
    <section
      aria-label="Simulação"
      className="bg-muted/40 flex flex-col gap-2 rounded-lg p-4 text-sm"
    >
      <h3 className="font-semibold">Simulação</h3>
      {!targetCents ? (
        <p className="text-muted-foreground">
          Informe o valor-alvo para simular.
        </p>
      ) : (
        <>
          <p>
            Chega em: <strong>{arrivalText(arrival, currentMonth)}</strong>
          </p>
          {needed !== null && (
            <div className="flex flex-wrap items-center gap-2">
              <p>{`Para chegar no prazo: ${formatBRL(needed)}/mês`}</p>
              {needed !== monthlyCents && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onUseMonthly(needed)}
                >
                  {`Usar ${formatBRL(needed)} por mês`}
                </Button>
              )}
            </div>
          )}
          {viability && <p className="text-muted-foreground">{viability}</p>}
        </>
      )}
    </section>
  )
}
