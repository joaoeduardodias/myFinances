import { formatBRL, getApiErrorMessage } from '@myfinances/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, BellOff, Sparkles } from 'lucide-react'
import { useId, useState } from 'react'

import { NativeSelect } from '@/components/native-select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  commentSimulation,
  decideSimulation,
  type PaymentMethod,
  type PurchaseSimulation,
  setSimulationAlert,
} from '@/http/advisor'
import { listAccounts } from '@/http/transactions'

import { SIMULATIONS_KEY } from './purchase-simulator'

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  CASH: 'à vista ou Pix',
  CARD: 'no cartão',
  BOOKLET: 'no carnê ou boleto',
}

function monthLabel(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString(
    'pt-BR',
    {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    },
  )
}

function shortDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

function waitText(wait: PurchaseSimulation['result']['wait']): string {
  if (!wait) return 'Com a sobra atual não dá para juntar.'
  if (wait.months === 0) return 'Já cabe no "Quanto posso gastar".'
  const months = wait.months === 1 ? '1 mês' : `${wait.months} meses`
  return `Juntando a sobra típica, dá em ${months} (${monthLabel(wait.month)}).`
}

function nowText(simulation: PurchaseSimulation): string {
  if (simulation.paymentMethod === 'CASH')
    return `À vista: ${formatBRL(simulation.totalCents)}`
  return `${simulation.installments}x de ${formatBRL(simulation.result.installmentCents)}`
}

function decisionText(simulation: PurchaseSimulation): string | null {
  if (simulation.decision === 'BOUGHT') {
    return simulation.recurrenceId
      ? `Compra registrada. Recorrente de ${simulation.installments} parcelas criado.`
      : 'Compra registrada.'
  }
  if (simulation.alertActive) return 'O alerta avisa quando der para comprar.'
  return null
}

export function SimulationCard({
  simulation,
}: {
  simulation: PurchaseSimulation
}) {
  const queryClient = useQueryClient()
  const titleId = useId()
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [accountId, setAccountId] = useState('')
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
      // A new loan recurrence changes the projection and the payables.
      if (updated.recurrenceId)
        queryClient.invalidateQueries({ queryKey: ['recurrences'] })
    },
    onError: (failure) => {
      setConfirming(false)
      return onError(failure)
    },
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
  const status = decisionText(simulation)

  return (
    <Card role="article" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId}>{simulation.description}</CardTitle>
        <CardDescription>{`${formatBRL(simulation.totalCents)} ${PAYMENT_LABEL[simulation.paymentMethod]}`}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">Quanto sobra no mês</h3>
          <p>
            {result.spendable.noIncomeConfigured
              ? 'Quanto posso gastar (sem renda configurada): '
              : `Quanto posso gastar${result.spendable.untilDate ? ` até ${shortDate(result.spendable.untilDate)}` : ''}: `}
            <span className="tabular-nums">{`${formatBRL(result.spendable.beforeCents)} → ${formatBRL(result.spendable.afterCents)}`}</span>
          </p>
          <p>
            {result.typicalSurplus ? (
              <>
                {'Sobra típica do mês: '}
                <span className="tabular-nums">{`${formatBRL(result.typicalSurplus.beforeCents)} → ${formatBRL(result.typicalSurplus.afterCents)}`}</span>
              </>
            ) : (
              'Sem meses suficientes para a sobra típica.'
            )}
          </p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <h3 className="sr-only">Comprar agora × esperar</h3>
          <div className="bg-muted/50 rounded-lg p-3">
            <p className="text-muted-foreground text-sm">Comprar agora</p>
            <p className="tabular-nums">{nowText(simulation)}</p>
          </div>
          <div className="bg-muted/50 rounded-lg p-3">
            <p className="text-muted-foreground text-sm">Esperar</p>
            <p>{waitText(result.wait)}</p>
          </div>
        </section>

        {comment !== undefined ? (
          <p className="flex gap-2 text-sm">
            <Sparkles className="text-primary size-4 shrink-0" aria-hidden />
            {comment ?? 'Comentário indisponível no momento.'}
          </p>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            disabled={ask.isPending}
            onClick={() => ask.mutate()}
          >
            <Sparkles aria-hidden />
            Comentário do consultor
          </Button>
        )}

        {status && <p className="text-muted-foreground text-sm">{status}</p>}
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}

        {simulation.decision !== 'BOUGHT' && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                isBooklet
                  ? setConfirming(true)
                  : decide.mutate({ decision: 'BOUGHT' })
              }
            >
              Comprei
            </Button>
            {simulation.decision !== 'WAITING' && (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => decide.mutate({ decision: 'WAITING' })}
              >
                Vou esperar
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => alert.mutate(!simulation.alertActive)}
            >
              {simulation.alertActive ? (
                <BellOff aria-hidden />
              ) : (
                <Bell aria-hidden />
              )}
              {simulation.alertActive ? 'Desligar alerta' : 'Salvar alerta'}
            </Button>
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Registrar a compra</AlertDialogTitle>
            <AlertDialogDescription>
              {`Criar o recorrente de ${simulation.installments} parcelas de ${formatBRL(result.installmentCents)}?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${titleId}-account`}>Conta (opcional)</Label>
            <NativeSelect
              id={`${titleId}-account`}
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
            >
              <option value="">Sem conta</option>
              {(accounts.data ?? [])
                .filter((account) => account.type === 'BANK')
                .map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
            </NativeSelect>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={decide.isPending}
              onClick={(event) => {
                // Keeps the dialog open until the API answers.
                event.preventDefault()
                decide.mutate({
                  decision: 'BOUGHT',
                  account: accountId || undefined,
                })
              }}
            >
              Criar e registrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
