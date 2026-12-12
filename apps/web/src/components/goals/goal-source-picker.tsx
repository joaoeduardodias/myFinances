import { formatBRL, formatDate } from '@myfinances/core'
import type { GoalSourceInput } from '@myfinances/core/http/goals'
import { useQuery } from '@tanstack/react-query'

import { Skeleton } from '@/components/ui/skeleton'
import { listGoalSources } from '@/http/goals'

type Option = {
  key: string
  source: GoalSourceInput
  name: string
  details: string
  takenByOther: boolean
}

const sourceKey = (s: GoalSourceInput) =>
  'investmentId' in s ? `i:${s.investmentId}` : `a:${s.accountId}`

export function GoalSourcePicker({
  goalId,
  value,
  onChange,
  error,
}: {
  /** The goal being edited: its own sources stay selectable. */
  goalId?: string
  value: GoalSourceInput[]
  onChange: (value: GoalSourceInput[]) => void
  error?: string
}) {
  const { data, isPending, isError } = useQuery({
    queryKey: ['goal-sources'],
    queryFn: listGoalSources,
  })
  const selected = new Set(value.map(sourceKey))

  const options: Option[] = [
    ...(data?.investments ?? []).map((i) => ({
      key: `i:${i.id}`,
      source: { investmentId: i.id },
      name: [i.name, i.institution].filter(Boolean).join(' · '),
      // Caixinhas share the same name: balance, rate and due date tell them apart.
      details: [
        formatBRL(i.balanceCents),
        i.investedCents !== null
          ? `aplicado ${formatBRL(i.investedCents)}`
          : null,
        i.rateLabel,
        i.dueDate ? `vence em ${formatDate(i.dueDate)}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      takenByOther: i.goalId !== null && i.goalId !== goalId,
    })),
    ...(data?.accounts ?? []).map((a) => ({
      key: `a:${a.id}`,
      source: { accountId: a.id },
      name: a.name,
      details: `Conta · ${formatBRL(a.balanceCents)}`,
      takenByOther: a.goalId !== null && a.goalId !== goalId,
    })),
  ]

  function toggle(option: Option, checked: boolean) {
    onChange(
      checked
        ? [...value, option.source]
        : value.filter((s) => sourceKey(s) !== option.key),
    )
  }

  return (
    <fieldset
      aria-label="Fontes da meta"
      className="flex flex-col gap-2"
      aria-describedby={error ? 'sources-error' : undefined}
    >
      <legend className="mb-1 text-sm font-medium">
        De onde vem o dinheiro
      </legend>
      {isPending && <Skeleton className="h-16" aria-busy="true" />}
      {isError && (
        <p className="text-sm">Não foi possível carregar as fontes.</p>
      )}
      {data && options.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Nenhum investimento nem conta de banco chegou pela Pluggy.
        </p>
      )}
      {options.map((option) => (
        <label
          key={option.key}
          className="has-[:disabled]:opacity-60 flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary"
        >
          <input
            type="checkbox"
            className="mt-1 size-4 accent-current"
            checked={selected.has(option.key)}
            disabled={option.takenByOther}
            onChange={(e) => toggle(option, e.target.checked)}
            aria-describedby={`${option.key}-details`}
          />
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-medium">{option.name}</span>
            <span
              id={`${option.key}-details`}
              className="text-muted-foreground text-xs"
            >
              {option.details}
            </span>
            {option.takenByOther && (
              <span className="text-muted-foreground text-xs">
                Já está em outra meta
              </span>
            )}
          </span>
        </label>
      ))}
      {error && (
        <p id="sources-error" role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </fieldset>
  )
}
