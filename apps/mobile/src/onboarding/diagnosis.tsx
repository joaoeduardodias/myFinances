import { formatBRL, reserveReasonText } from '@myfinances/core'
import type { ProfileAnswersResponse } from '@myfinances/core/http/profile'
import { router } from 'expo-router'
import { Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { SubmitButton } from '@/components/submit-button'

/** What the app now takes into account, by rule (no AI). */
export function Diagnosis({ profile }: { profile: ProfileAnswersResponse }) {
  const { answers, reserve } = profile
  const targetCents = reserve.targetMonths * reserve.essentialMedianCents
  const dependentsCost = answers.dependents.reduce(
    (sum, d) => sum + (d.monthlyCostCents ?? 0),
    0,
  )
  const goal = answers.mainGoal

  return (
    <View className="gap-4 rounded-xl border border-border bg-card p-5">
      <Text
        accessibilityRole="header"
        className="font-display text-xl text-foreground"
      >
        Pronto! Isto é o que o app passou a considerar
      </Text>
      <View className="gap-1">
        <Text className="font-label text-sm text-muted-foreground">
          Reserva de emergência
        </Text>
        <Text className="font-label-strong text-base text-foreground">
          {reserveReasonText(
            reserve.targetMonths,
            reserve.reasons,
            answers.dependents.length,
          )}
        </Text>
        <Text className="font-label text-sm text-foreground">
          {reserve.essentialMedianCents > 0
            ? `Guardado hoje: ${formatBRL(reserve.savedCents)} de ${formatBRL(targetCents)}`
            : 'Sem gasto essencial nos últimos 6 meses para calcular o alvo em reais.'}
        </Text>
      </View>
      {dependentsCost > 0 ? (
        <Text className="font-label text-sm text-foreground">
          {`Custo dos dependentes: ${formatBRL(dependentsCost)} por mês`}
        </Text>
      ) : null}
      <Text className="font-label text-sm text-foreground">
        O consultor passa a considerar suas respostas.
      </Text>
      {goal ? (
        <ActionButton
          label="Criar meta com seu objetivo"
          onPress={() =>
            router.push({
              pathname: '/goal-new',
              params: answers.mainGoalDeadline
                ? { name: goal, deadline: answers.mainGoalDeadline }
                : { name: goal },
            })
          }
        />
      ) : null}
      <SubmitButton
        label="Ir para o Início"
        onPress={() => router.replace('/')}
      />
    </View>
  )
}
