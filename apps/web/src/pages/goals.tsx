import {
  formatBRL,
  getApiErrorMessage,
  goalPace,
  goalProgressPercent,
  goalTerm,
  pickOptimization,
  todayInSaoPaulo,
} from '@myfinances/core'
import type { SavingsGoal } from '@myfinances/core/http/goals'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'

import { GoalCard } from '@/components/goals/goal-card'
import {
  invalidateGoals,
  ProgressBar,
  percentText,
  useGoalsList,
} from '@/components/goals/goal-utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { updateGoal } from '@/http/goals'

const FILTERS = [
  { key: 'all', label: 'Todas' },
  { key: 'SHORT', label: 'Curto prazo' },
  { key: 'MEDIUM', label: 'Médio prazo' },
  { key: 'LONG', label: 'Longo prazo' },
  { key: 'COMPLETED', label: 'Concluídas' },
  { key: 'ARCHIVED', label: 'Arquivadas' },
] as const

type FilterKey = (typeof FILTERS)[number]['key']

const inProgress = (goal: SavingsGoal) =>
  goal.status === 'ACTIVE' || goal.status === 'PAUSED'

function matches(
  goal: SavingsGoal,
  filter: FilterKey,
  currentMonth: string,
): boolean {
  if (filter === 'COMPLETED' || filter === 'ARCHIVED')
    return goal.status === filter
  if (!inProgress(goal)) return false
  return filter === 'all' || goalTerm(goal, currentMonth) === filter
}

function GoalsSummary({
  goals,
  currentMonth,
}: {
  goals: SavingsGoal[]
  currentMonth: string
}) {
  const saved = goals.reduce((sum, g) => sum + g.savedCents, 0)
  const target = goals.reduce((sum, g) => sum + g.targetCents, 0)
  const monthly = goals
    .filter((g) => g.status === 'ACTIVE')
    .reduce((sum, g) => sum + g.monthlyCents, 0)
  const paces = goals
    .filter((g) => g.status === 'ACTIVE')
    .map((g) => goalPace(g, currentMonth))
  const onTrack = paces.filter((p) => p === 'ON_TRACK').length
  const behind = paces.filter((p) => p === 'BEHIND').length
  const percent = goalProgressPercent({
    savedCents: saved,
    targetCents: target,
  })

  return (
    <Card
      role="region"
      aria-label="Resumo das metas"
      className="gap-3 px-6 py-5"
    >
      <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
        Total guardado em metas
      </p>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="text-3xl font-bold tabular-nums">{formatBRL(saved)}</p>
        <p className="text-muted-foreground">{`de ${formatBRL(target)}`}</p>
      </div>
      <ProgressBar value={percent} label="Progresso geral das metas" />
      <div className="text-muted-foreground flex flex-wrap justify-between gap-2 text-sm">
        <span>{`${percentText(percent)} do alvo`}</span>
        <span>
          Aporte planejado{' '}
          <strong className="text-foreground">{`${formatBRL(monthly)}/mês`}</strong>
        </span>
        <span>{`${onTrack} no ritmo · ${behind} ${behind === 1 ? 'precisa' : 'precisam'} de ajuste`}</span>
      </div>
    </Card>
  )
}

function OptimizationCard({
  goals,
  currentMonth,
  freeSurplusCents,
}: {
  goals: SavingsGoal[]
  currentMonth: string
  freeSurplusCents: number | null
}) {
  const queryClient = useQueryClient()
  const suggestion = pickOptimization(goals, currentMonth, freeSurplusCents)
  const goal = goals.find((g) => g.id === suggestion?.goalId)
  const apply = useMutation({
    mutationFn: (input: { id: string; monthlyCents: number }) =>
      updateGoal(input.id, { monthlyCents: input.monthlyCents }),
    onSuccess: async () => {
      await invalidateGoals(queryClient)
      toast.success('Aporte atualizado.')
    },
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(error, 'Não foi possível atualizar o aporte.'),
      ),
  })
  if (!suggestion || !goal) return null

  return (
    <Card
      role="region"
      aria-label="Sugestão de aporte"
      className="gap-3 px-6 py-5"
    >
      <h2 className="flex items-center gap-2 font-semibold">
        <Sparkles className="text-primary size-4" aria-hidden />
        Otimização de aporte
      </h2>
      <p className="text-sm">
        {`Some ${formatBRL(suggestion.extraCents)} por mês em ${goal.name} para chegar no prazo.`}
      </p>
      <Button
        className="self-start"
        disabled={apply.isPending}
        onClick={() =>
          apply.mutate({
            id: goal.id,
            monthlyCents: goal.monthlyCents + suggestion.extraCents,
          })
        }
      >
        Aplicar
      </Button>
    </Card>
  )
}

export function GoalsPage() {
  const { data, isPending, isError, refetch } = useGoalsList()
  const [filter, setFilter] = useState<FilterKey>('all')
  const currentMonth = todayInSaoPaulo().slice(0, 7)
  const goals = data?.goals ?? []
  const visible = goals.filter((g) => matches(g, filter, currentMonth))

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Metas e sonhos</h1>
          <p className="text-muted-foreground text-sm">
            Quanto falta, quando chega e quanto guardar por mês.
          </p>
        </div>
        <Button asChild>
          <Link to="/metas/nova">
            <Plus aria-hidden />
            Nova meta
          </Link>
        </Button>
      </div>

      {isPending && <Skeleton className="h-40" aria-busy="true" />}
      {isError && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-lg border p-4"
        >
          <p className="text-sm">Não foi possível carregar as metas.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      )}
      {data && goals.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Nenhuma meta ainda. Crie a primeira.
        </p>
      )}
      {data && goals.length > 0 && (
        <>
          <GoalsSummary
            goals={goals.filter(inProgress)}
            currentMonth={currentMonth}
          />
          <OptimizationCard
            goals={goals}
            currentMonth={currentMonth}
            freeSurplusCents={data.freeSurplusCents}
          />
          <fieldset
            className="flex gap-2 overflow-x-auto pb-1"
            aria-label="Filtrar metas"
          >
            {FILTERS.map((f) => (
              <Button
                key={f.key}
                size="sm"
                variant={filter === f.key ? 'default' : 'outline'}
                aria-pressed={filter === f.key}
                className="shrink-0 rounded-full"
                onClick={() => setFilter(f.key)}
              >
                {f.label}
              </Button>
            ))}
          </fieldset>
          {visible.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Nenhuma meta neste filtro.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {visible.map((goal) => (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  currentMonth={currentMonth}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
