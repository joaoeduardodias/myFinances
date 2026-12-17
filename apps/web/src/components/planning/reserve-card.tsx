import { formatBRL, missingText } from '@myfinances/core'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { CategoryLimits } from '@/http/limits'

/** Guardado hoje contra a reserva-alvo do perfil (meses × mediana do essencial). */
export function ReserveCard({
  reserve,
}: {
  reserve: CategoryLimits['reserve']
}) {
  return (
    <Card role="region" aria-labelledby="reserve-title">
      <CardHeader>
        <CardTitle>
          <h2 id="reserve-title">Reserva de emergência</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <p className="text-2xl font-semibold tabular-nums">
          {formatBRL(reserve.savedCents)}
        </p>
        {reserve.targetCents === null ? (
          <p className="text-muted-foreground text-sm">
            {missingText('NO_ESSENTIAL')}
          </p>
        ) : (
          <>
            <p className="text-muted-foreground text-sm">
              {`Alvo: ${formatBRL(reserve.targetCents)} (${reserve.targetMonths} meses do essencial)`}
            </p>
            <p className="text-sm font-medium">
              {reserve.missingCents
                ? `Faltam ${formatBRL(reserve.missingCents)}`
                : 'Reserva completa'}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
