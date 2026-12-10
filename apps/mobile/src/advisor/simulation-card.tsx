import {
  formatBRL,
  getApiErrorMessage,
  purchaseDecisionText,
  purchaseNowText,
  purchaseWaitText,
} from '@myfinances/core'
import {
  commentSimulation,
  decideSimulation,
  type PaymentMethod,
  type PurchaseSimulation,
  setSimulationAlert,
} from '@myfinances/core/http/advisor'
import { listAccounts } from '@myfinances/core/http/transactions'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { ChoiceChips } from '@/components/choice-chips'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'

import { SIMULATIONS_KEY } from './purchase-simulator'

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  CASH: 'à vista ou Pix',
  CARD: 'no cartão',
  BOOKLET: 'no carnê ou boleto',
}
const NO_ACCOUNT = 'none'

function shortDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

function ActionButton({
  label,
  onPress,
  disabled,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-11 justify-center rounded-lg border border-border px-4 disabled:opacity-60"
    >
      <Text className="font-label-strong text-sm text-foreground">{label}</Text>
    </Pressable>
  )
}

export function SimulationCard({
  simulation,
}: {
  simulation: PurchaseSimulation
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [accountId, setAccountId] = useState(NO_ACCOUNT)
  const [comment, setComment] = useState<string | null | undefined>(
    simulation.comment ?? undefined,
  )
  const { result } = simulation
  const isBooklet = simulation.paymentMethod === 'BOOKLET'

  const accounts = useQuery({
    queryKey: ['accounts'],
    queryFn: listAccounts,
    enabled: confirming,
  })

  function replace(updated: PurchaseSimulation) {
    queryClient.setQueryData<{ simulations: PurchaseSimulation[] }>(
      SIMULATIONS_KEY,
      (old) =>
        old
          ? {
              simulations: old.simulations.map((s) =>
                s.id === updated.id ? updated : s,
              ),
            }
          : old,
    )
  }
  const onError = async (failure: unknown) =>
    setError(
      await getApiErrorMessage(
        failure,
        'Não foi possível registrar. Tente novamente.',
      ),
    )

  const decide = useMutation({
    mutationFn: ({
      decision,
      account,
    }: {
      decision: 'BOUGHT' | 'WAITING'
      account?: string
    }) => decideSimulation(simulation.id, decision, account),
    onMutate: () => setError(null),
    onSuccess: ({ simulation: updated }) => {
      replace(updated)
      setConfirming(false)
      if (updated.recurrenceId)
        queryClient.invalidateQueries({ queryKey: ['recurrences'] })
    },
    onError,
  })
  const alert = useMutation({
    mutationFn: (active: boolean) => setSimulationAlert(simulation.id, active),
    onMutate: () => setError(null),
    onSuccess: ({ simulation: updated }) => replace(updated),
    onError,
  })
  const ask = useMutation({
    mutationFn: () => commentSimulation(simulation.id),
    onSuccess: ({ comment: text }) => setComment(text),
    onError: () => setComment(null),
  })

  const busy = decide.isPending || alert.isPending
  const status = purchaseDecisionText(simulation)
  const banks = (accounts.data ?? []).filter(
    (account) => account.type === 'BANK',
  )

  return (
    <View className="gap-4 rounded-xl border border-border bg-card p-4">
      <View className="gap-1">
        <Text
          accessibilityRole="header"
          className="font-label-strong text-base text-foreground"
        >
          {simulation.description}
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          {`${formatBRL(simulation.totalCents)} ${PAYMENT_LABEL[simulation.paymentMethod]}`}
        </Text>
      </View>

      <View className="gap-1">
        <Text className="font-label-strong text-sm text-foreground">
          Quanto sobra no mês
        </Text>
        <Text className="font-label text-sm text-foreground">
          {`${
            result.spendable.noIncomeConfigured
              ? 'Quanto posso gastar (sem renda configurada)'
              : `Quanto posso gastar${result.spendable.untilDate ? ` até ${shortDate(result.spendable.untilDate)}` : ''}`
          }: ${formatBRL(result.spendable.beforeCents)} → ${formatBRL(result.spendable.afterCents)}`}
        </Text>
        <Text className="font-label text-sm text-foreground">
          {result.typicalSurplus
            ? `Sobra típica do mês: ${formatBRL(result.typicalSurplus.beforeCents)} → ${formatBRL(result.typicalSurplus.afterCents)}`
            : 'Sem meses suficientes para a sobra típica.'}
        </Text>
      </View>

      <View className="gap-2">
        <View className="rounded-lg bg-muted p-3">
          <Text className="font-label text-xs text-muted-foreground">
            Comprar agora
          </Text>
          <Text className="font-label text-sm text-foreground">
            {purchaseNowText(simulation)}
          </Text>
        </View>
        <View className="rounded-lg bg-muted p-3">
          <Text className="font-label text-xs text-muted-foreground">
            Esperar
          </Text>
          <Text className="font-label text-sm text-foreground">
            {purchaseWaitText(result.wait)}
          </Text>
        </View>
      </View>

      {comment !== undefined ? (
        <Text className="font-label text-sm text-foreground">
          {comment ?? 'Comentário indisponível no momento.'}
        </Text>
      ) : (
        <ActionButton
          label="Comentário do consultor"
          disabled={ask.isPending}
          onPress={() => ask.mutate()}
        />
      )}

      {status ? (
        <Text className="font-label text-sm text-muted-foreground">
          {status}
        </Text>
      ) : null}
      <FormError message={error} />

      {confirming ? (
        <View className="gap-3 rounded-lg border border-border p-3">
          <Text className="font-label text-sm text-foreground">
            {`Criar o recorrente de ${simulation.installments} parcelas de ${formatBRL(result.installmentCents)}?`}
          </Text>
          <ChoiceChips
            label="Conta (opcional)"
            options={[
              { value: NO_ACCOUNT, label: 'Sem conta' },
              ...banks.map((a) => ({ value: a.id, label: a.name })),
            ]}
            value={accountId}
            onChange={setAccountId}
          />
          <SubmitButton
            label="Criar e registrar"
            loading={decide.isPending}
            onPress={() =>
              decide.mutate({
                decision: 'BOUGHT',
                account: accountId === NO_ACCOUNT ? undefined : accountId,
              })
            }
          />
          <ActionButton label="Cancelar" onPress={() => setConfirming(false)} />
        </View>
      ) : simulation.decision !== 'BOUGHT' ? (
        <View className="flex-row flex-wrap gap-2">
          <ActionButton
            label="Comprei"
            disabled={busy}
            onPress={() =>
              isBooklet
                ? setConfirming(true)
                : decide.mutate({ decision: 'BOUGHT' })
            }
          />
          {simulation.decision !== 'WAITING' ? (
            <ActionButton
              label="Vou esperar"
              disabled={busy}
              onPress={() => decide.mutate({ decision: 'WAITING' })}
            />
          ) : null}
          <ActionButton
            label={simulation.alertActive ? 'Desligar alerta' : 'Salvar alerta'}
            disabled={busy}
            onPress={() => alert.mutate(!simulation.alertActive)}
          />
        </View>
      ) : null}
    </View>
  )
}
