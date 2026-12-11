import {
  annualToMonthlyRate,
  type DebtSimulation,
  debtOptionLabel,
  formatBRL,
  formatRate,
  formatShortMonth,
  monthsSavedText,
  type PayoffScenario,
  simulableDebts,
  simulateDebt,
  simulationProblem,
  todayInSaoPaulo,
} from '@myfinances/core'
import type { Debt } from '@myfinances/core/http/holdings'
import { useState } from 'react'
import { Text, View } from 'react-native'

import { ChoiceChips } from '@/components/choice-chips'
import { TextField } from '@/components/text-field'
import { SectionCard } from '@/home/section-card'

function Scenario({
  title,
  scenario,
}: {
  title: string
  scenario: PayoffScenario
}) {
  return (
    <View className="flex-1 gap-0.5 rounded-lg bg-muted px-4 py-3">
      <Text className="font-label-strong text-sm text-foreground">{title}</Text>
      <Text className="font-label text-xs text-muted-foreground">
        {`Termina em ${formatShortMonth(scenario.endsOn)}`}
      </Text>
      <Text className="font-label text-xs text-foreground">
        {`${formatBRL(scenario.interestCents)} de juros`}
      </Text>
    </View>
  )
}

function Result({
  simulation,
  extra,
}: {
  simulation: DebtSimulation
  extra: string
}) {
  if (simulation.kind !== 'ok') {
    const problem = simulationProblem(simulation, extra)
    return (
      <Text
        className={`font-label text-sm ${problem.tone === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {problem.text}
      </Text>
    )
  }
  return (
    <View className="gap-3">
      <View className="flex-row gap-3">
        <Scenario title="Pagando normal" scenario={simulation.normal} />
        <Scenario title="Com o extra" scenario={simulation.faster} />
      </View>
      <Text className="font-label-strong text-sm text-foreground">
        {`Você paga ${formatBRL(simulation.savedInterestCents)} a menos de juros e termina ${monthsSavedText(simulation.monthsSaved)} antes.`}
      </Text>
    </View>
  )
}

/** Pagar normal × pagar um extra todo mês, por regra (sem IA). */
export function PayoffSimulator({ debts }: { debts: Debt[] }) {
  const options = simulableDebts(debts)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [extra, setExtra] = useState('')
  const [rate, setRate] = useState('')
  const debt = options.find((d) => d.id === selectedId) ?? options[0]

  return (
    <SectionCard testID="payoff-simulator">
      <View accessibilityLabel="Simulador de quitação" className="gap-4">
        <View className="gap-1">
          <Text
            accessibilityRole="header"
            className="font-display text-lg text-foreground"
          >
            Simulador de quitação
          </Text>
          <Text className="font-label text-sm text-muted-foreground">
            Quanto muda pagando um valor a mais todo mês. O app não paga nada: é
            só a conta.
          </Text>
        </View>

        {!debt ? (
          <Text className="font-label text-sm text-muted-foreground">
            Nenhum contrato com parcela mensal para simular.
          </Text>
        ) : (
          <>
            <ChoiceChips
              label="Contrato"
              options={options.map((option) => ({
                value: option.id,
                label: debtOptionLabel(option),
              }))}
              value={debt.id}
              onChange={setSelectedId}
            />
            <TextField
              label="Extra por mês (R$)"
              keyboardType="decimal-pad"
              value={extra}
              onChangeText={setExtra}
            />
            <View className="gap-1">
              <TextField
                label="Juros ao mês (%)"
                keyboardType="decimal-pad"
                value={rate}
                onChangeText={setRate}
              />
              <Text className="font-label text-xs text-muted-foreground">
                {debt.annualRate === null
                  ? 'Sem CET: veja a taxa no contrato.'
                  : `Em branco: usa o CET do contrato (${formatRate(annualToMonthlyRate(debt.annualRate))} a.m.).`}
              </Text>
            </View>
            <View accessibilityLiveRegion="polite">
              <Result
                simulation={simulateDebt(
                  debt,
                  { extra, rate },
                  todayInSaoPaulo().slice(0, 7),
                )}
                extra={extra}
              />
            </View>
          </>
        )}
      </View>
    </SectionCard>
  )
}
