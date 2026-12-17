import { formatBRL, reserveReasonText } from '@myfinances/core'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { ProfileAnswersResponse } from '@/http/profile'

/** What the app now takes into account, by rule (no AI). */
export function Diagnosis({ profile }: { profile: ProfileAnswersResponse }) {
  const { answers, reserve } = profile
  const targetCents = reserve.targetMonths * reserve.essentialMedianCents
  const dependentsCost = answers.dependents.reduce(
    (sum, d) => sum + (d.monthlyCostCents ?? 0),
    0,
  )
  const goalLink = answers.mainGoal
    ? `/metas/nova?${new URLSearchParams({
        nome: answers.mainGoal,
        ...(answers.mainGoalDeadline
          ? { prazo: answers.mainGoalDeadline }
          : {}),
      })}`
    : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Pronto! Isto é o que o app passou a considerar</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-sm">Reserva de emergência</p>
          <p className="font-medium">
            {reserveReasonText(
              reserve.targetMonths,
              reserve.reasons,
              answers.dependents.length,
            )}
          </p>
          <p className="text-sm">
            {reserve.essentialMedianCents > 0
              ? `Guardado hoje: ${formatBRL(reserve.savedCents)} de ${formatBRL(targetCents)}`
              : 'Sem gasto essencial nos últimos 6 meses para calcular o alvo em reais.'}
          </p>
        </div>
        {dependentsCost > 0 && (
          <p className="text-sm">
            Custo dos dependentes: {formatBRL(dependentsCost)} por mês
          </p>
        )}
        <p className="text-sm">
          O consultor passa a considerar suas respostas.
        </p>
        <div className="flex flex-wrap gap-2">
          {goalLink && (
            <Button asChild variant="outline">
              <Link to={goalLink}>Criar meta com seu objetivo</Link>
            </Button>
          )}
          <Button asChild>
            <Link to="/">Ir para o Início</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
