import {
  arrivalText,
  formatBRL,
  getApiErrorMessage,
  goalProgressPercent,
  isRealIsoDate,
  LINKED_CONTRIBUTION_TEXT,
  monthsToTarget,
  parseReaisToCents,
  todayInSaoPaulo,
} from '@myfinances/core'
import type { SavingsGoal } from '@myfinances/core/http/goals'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2Icon, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createContribution } from '@/http/goals'

import { centsToInput, invalidateGoals, percentText } from './goal-utils'

type Kind = 'DEPOSIT' | 'WITHDRAWAL'

function outlook(goal: SavingsGoal, savedCents: number, currentMonth: string) {
  const next = { ...goal, savedCents }
  return `${percentText(goalProgressPercent(next))} · ${arrivalText(monthsToTarget(next), currentMonth)}`
}

export function GoalContributionDialog({
  goal,
  freeSurplusCents,
}: {
  goal: SavingsGoal
  freeSurplusCents: number | null
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind>('DEPOSIT')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayInSaoPaulo())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const currentMonth = todayInSaoPaulo().slice(0, 7)
  const linked = goal.mode === 'LINKED'
  const amountCents = parseReaisToCents(amount)
  const missing = Math.max(0, goal.targetCents - goal.savedCents)
  const after = amountCents
    ? goal.savedCents + (kind === 'DEPOSIT' ? amountCents : -amountCents)
    : null

  const save = useMutation({
    mutationFn: () =>
      createContribution(goal.id, {
        kind,
        amountCents: amountCents ?? 0,
        date,
        note: note.trim() || null,
      }),
    onSuccess: async () => {
      await invalidateGoals(queryClient)
      toast.success(
        kind === 'DEPOSIT' ? 'Aporte registrado.' : 'Resgate registrado.',
      )
      setOpen(false)
    },
    onError: async (e) =>
      setError(await getApiErrorMessage(e, 'Não foi possível registrar.')),
  })

  function reset(next: boolean) {
    setOpen(next)
    if (next) {
      setKind('DEPOSIT')
      setAmount('')
      setDate(todayInSaoPaulo())
      setNote('')
      setError(null)
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!amountCents) return setError('Informe um valor maior que zero.')
    if (!isRealIsoDate(date)) return setError('Informe uma data válida.')
    if (date > todayInSaoPaulo())
      return setError('A data não pode ser no futuro.')
    setError(null)
    save.mutate()
  }

  const shortcuts = [
    freeSurplusCents && freeSurplusCents > 0
      ? { label: 'Sobra livre', cents: freeSurplusCents }
      : null,
    missing > 0 ? { label: 'O que falta', cents: missing } : null,
  ].filter((s): s is { label: string; cents: number } => s !== null)

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden />
          Aporte extra
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              {linked ? 'Simular aporte extra' : 'Aporte extra'}
            </DialogTitle>
            <DialogDescription>
              {linked ? LINKED_CONTRIBUTION_TEXT : goal.name}
            </DialogDescription>
          </DialogHeader>

          {!linked && (
            <fieldset className="flex gap-2">
              <legend className="sr-only">Tipo</legend>
              {(
                [
                  ['DEPOSIT', 'Aporte'],
                  ['WITHDRAWAL', 'Resgate'],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className="has-[:checked]:border-primary flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <input
                    type="radio"
                    name="contribution-kind"
                    value={value}
                    checked={kind === value}
                    onChange={() => setKind(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contribution-amount">Valor</Label>
            <Input
              id="contribution-amount"
              inputMode="decimal"
              placeholder="R$ 0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {shortcuts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {shortcuts.map((s) => (
                  <Button
                    key={s.label}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAmount(centsToInput(s.cents))}
                  >
                    {`${s.label} · ${formatBRL(s.cents)}`}
                  </Button>
                ))}
              </div>
            )}
          </div>

          {!linked && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="contribution-date">Data</Label>
                <Input
                  id="contribution-date"
                  type="date"
                  max={todayInSaoPaulo()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="contribution-note">Observação</Label>
                <Input
                  id="contribution-note"
                  value={note}
                  maxLength={120}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="bg-muted/40 flex flex-col gap-1 rounded-lg p-3 text-sm">
            <p>{`Agora: ${outlook(goal, goal.savedCents, currentMonth)}`}</p>
            {after !== null && (
              <p className="font-medium">{`Depois: ${outlook(goal, Math.max(0, after), currentMonth)}`}</p>
            )}
          </div>

          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}

          {!linked && (
            <DialogFooter>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && (
                  <Loader2Icon className="animate-spin" aria-hidden />
                )}
                Registrar
              </Button>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
