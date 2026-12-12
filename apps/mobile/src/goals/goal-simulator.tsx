import {
  arrivalText,
  formatBRL,
  monthsBetween,
  monthsToTarget,
  parseReaisToCents,
  requiredMonthly,
  viabilityText,
} from '@myfinances/core'
import { Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'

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
  /** `YYYY-MM` or anything else when not a valid month yet. */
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
  const validDeadline = /^\d{4}-(0[1-9]|1[0-2])$/.test(deadline)
  const needed =
    targetCents && validDeadline
      ? requiredMonthly({
          ...base,
          months: monthsBetween(currentMonth, deadline),
        })
      : null
  const viability =
    monthlyCents > 0 ? viabilityText(monthlyCents, freeSurplusCents) : null

  return (
    <View
      accessibilityLabel="Simulação"
      className="gap-2 rounded-lg bg-muted/40 p-4"
    >
      <Text className="font-label-strong text-sm text-foreground">
        Simulação
      </Text>
      {!targetCents ? (
        <Text className="font-label text-sm text-muted-foreground">
          Informe o valor-alvo para simular.
        </Text>
      ) : (
        <>
          <Text className="font-label text-sm text-foreground">Chega em:</Text>
          <Text className="font-label-strong text-sm text-foreground">
            {arrivalText(arrival, currentMonth)}
          </Text>
          {needed !== null ? (
            <>
              <Text className="font-label text-sm text-foreground">{`Para chegar no prazo: ${formatBRL(needed)}/mês`}</Text>
              {needed !== monthlyCents ? (
                <ActionButton
                  label={`Usar ${formatBRL(needed)} por mês`}
                  onPress={() => onUseMonthly(needed)}
                />
              ) : null}
            </>
          ) : null}
          {viability ? (
            <Text className="font-label text-sm text-muted-foreground">
              {viability}
            </Text>
          ) : null}
        </>
      )}
    </View>
  )
}
