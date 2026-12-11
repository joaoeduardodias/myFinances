import {
  annualToMonthlyRate,
  type DebtSimulation,
  formatBRL,
  formatRate,
  formatShortMonth,
  type PayoffScenario,
  simulableDebts,
  simulateDebt,
  todayInSaoPaulo,
} from '@myfinances/core'
import { Calculator } from 'lucide-react'
import { useId, useState } from 'react'

import { NativeSelect } from '@/components/native-select'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Debt } from '@/http/holdings'

const MESSAGES: Partial<Record<DebtSimulation['kind'], string>> = {
  'invalid-rate': 'Juros inválidos: use um número como 1,5.',
  'missing-rate': 'Informe os juros ao mês: este empréstimo foi lançado à mão.',
  'payment-below-interest':
    'A parcela não cobre os juros do mês: com esses números o saldo não diminui.',
}

function debtOption(debt: Debt): string {
  return debt.institution ? `${debt.name} (${debt.institution})` : debt.name
}

function Scenario({
  title,
  scenario,
}: {
  title: string
  scenario: PayoffScenario
}) {
  return (
    <div className="bg-muted/40 flex flex-col gap-0.5 rounded-lg px-4 py-3">
      <p className="text-sm font-medium">{title}</p>
      <p className="text-muted-foreground text-xs">{`Termina em ${formatShortMonth(scenario.endsOn)}`}</p>
      <p className="text-xs tabular-nums">{`${formatBRL(scenario.interestCents)} de juros`}</p>
    </div>
  )
}

function Result({
  simulation,
  extra,
}: {
  simulation: DebtSimulation
  extra: string
}) {
  if (simulation.kind === 'invalid-extra') {
    return extra.trim() === '' ? (
      <p className="text-muted-foreground text-sm">
        Digite quanto pagaria a mais por mês para comparar.
      </p>
    ) : (
      <p className="text-destructive text-sm">
        Valor inválido: use um valor como 300,00.
      </p>
    )
  }
  if (simulation.kind !== 'ok') {
    return (
      <p className="text-destructive text-sm">{MESSAGES[simulation.kind]}</p>
    )
  }
  const months = simulation.monthsSaved
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Scenario title="Pagando normal" scenario={simulation.normal} />
        <Scenario title="Com o extra" scenario={simulation.faster} />
      </div>
      <p className="text-sm font-medium">
        {`Você paga ${formatBRL(simulation.savedInterestCents)} a menos de juros e termina ${months} ${months === 1 ? 'mês' : 'meses'} antes.`}
      </p>
    </div>
  )
}

/** Pagar normal × pagar um extra todo mês, por regra (sem IA). */
export function PayoffSimulator({ debts }: { debts: Debt[] }) {
  const ids = { debt: useId(), extra: useId(), rate: useId() }
  const options = simulableDebts(debts)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [extra, setExtra] = useState('')
  const [rate, setRate] = useState('')
  const debt = options.find((d) => d.id === selectedId) ?? options[0]

  return (
    <Card
      role="region"
      aria-label="Simulador de quitação"
      className="gap-4 px-6 py-5"
    >
      <div>
        <h2 className="flex items-center gap-2 font-semibold">
          <Calculator className="text-primary size-4" aria-hidden />
          Simulador de quitação
        </h2>
        <p className="text-muted-foreground text-sm">
          Quanto muda pagando um valor a mais todo mês. O app não paga nada: é
          só a conta.
        </p>
      </div>

      {!debt ? (
        <p className="text-muted-foreground text-sm">
          Nenhum contrato com parcela mensal para simular.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5 sm:col-span-3">
              <Label htmlFor={ids.debt}>Contrato</Label>
              <NativeSelect
                id={ids.debt}
                value={debt.id}
                onChange={(event) => setSelectedId(event.target.value)}
              >
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {debtOption(option)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={ids.extra}>Extra por mês (R$)</Label>
              <Input
                id={ids.extra}
                inputMode="decimal"
                placeholder="300,00"
                value={extra}
                onChange={(event) => setExtra(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor={ids.rate}>Juros ao mês (%)</Label>
              <Input
                id={ids.rate}
                inputMode="decimal"
                placeholder={
                  debt.annualRate === null
                    ? '1,5'
                    : formatRate(annualToMonthlyRate(debt.annualRate)).replace(
                        '%',
                        '',
                      )
                }
                value={rate}
                onChange={(event) => setRate(event.target.value)}
              />
              <p className="text-muted-foreground text-xs">
                {debt.annualRate === null
                  ? 'Sem CET: veja a taxa no contrato.'
                  : 'Em branco: usa o CET do contrato.'}
              </p>
            </div>
          </div>
          <div aria-live="polite">
            <Result
              simulation={simulateDebt(
                debt,
                { extra, rate },
                todayInSaoPaulo().slice(0, 7),
              )}
              extra={extra}
            />
          </div>
        </>
      )}
    </Card>
  )
}
