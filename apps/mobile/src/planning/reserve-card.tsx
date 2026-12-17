import { formatBRL, missingText } from '@myfinances/core'
import type { CategoryLimits } from '@myfinances/core/http/limits'
import { Text, View } from 'react-native'

/** Guardado hoje contra a reserva-alvo do perfil (meses × mediana do essencial). */
export function ReserveCard({
  reserve,
}: {
  reserve: CategoryLimits['reserve']
}) {
  return (
    <View
      accessibilityLabel="Reserva de emergência"
      className="gap-1 rounded-xl border border-border bg-card p-5"
    >
      <Text
        accessibilityRole="header"
        className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
      >
        Reserva de emergência
      </Text>
      <Text className="font-display text-2xl text-foreground">
        {formatBRL(reserve.savedCents)}
      </Text>
      {reserve.targetCents === null ? (
        <Text className="font-label text-sm text-muted-foreground">
          {missingText('NO_ESSENTIAL')}
        </Text>
      ) : (
        <>
          <Text className="font-label text-sm text-muted-foreground">
            {`Alvo: ${formatBRL(reserve.targetCents)} (${reserve.targetMonths} meses do essencial)`}
          </Text>
          <Text className="font-label-strong text-sm text-foreground">
            {reserve.missingCents
              ? `Faltam ${formatBRL(reserve.missingCents)}`
              : 'Reserva completa'}
          </Text>
        </>
      )}
    </View>
  )
}
