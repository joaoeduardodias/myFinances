import {
  formatBRL,
  formatShortMonth,
  GOAL_CATEGORY_LABELS,
  GOAL_PACE_LABELS,
  getApiErrorMessage,
  goalPace,
  goalProgressPercent,
  SOURCES_MISSING_TEXT,
  todayInSaoPaulo,
} from '@myfinances/core'
import type { GoalUpdate, SavingsGoal } from '@myfinances/core/http/goals'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'

import { GoalContributionDialog } from '@/components/goals/goal-contribution-dialog'
import { GoalContributionsTable } from '@/components/goals/goal-contributions-table'
import { GoalForm } from '@/components/goals/goal-form'
import { GoalHistoryChart } from '@/components/goals/goal-history-chart'
import { GoalScenarios } from '@/components/goals/goal-scenarios'
import {
  GOAL_CATEGORY_ICONS,
  invalidateGoals,
  ProgressBar,
  percentText,
  useGoalsList,
} from '@/components/goals/goal-utils'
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
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { deleteGoal, getGoal, updateGoal } from '@/http/goals'

function statusLabel(goal: SavingsGoal, currentMonth: string) {
  if (goal.status === 'PAUSED') return 'Pausada'
  if (goal.status === 'ARCHIVED') return 'Arquivada'
  if (goal.status === 'COMPLETED') {
    return goal.completedAt
      ? `Concluída em ${formatShortMonth(goal.completedAt.slice(0, 7))}`
      : 'Concluída'
  }
  return GOAL_PACE_LABELS[goalPace(goal, currentMonth)]
}

function SavedHeader({
  goal,
  currentMonth,
}: {
  goal: SavingsGoal
  currentMonth: string
}) {
  const percent = goalProgressPercent(goal)
  const missing = Math.max(0, goal.targetCents - goal.savedCents)
  const showSplit = goal.mode === 'LINKED' && goal.investedCents !== null

  return (
    <Card role="region" aria-label="Guardado" className="gap-3 px-6 py-5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="text-3xl font-bold tabular-nums">
          {formatBRL(goal.savedCents)}
        </p>
        <p className="text-muted-foreground">{`de ${formatBRL(goal.targetCents)}`}</p>
      </div>
      <ProgressBar value={percent} label={`Progresso de ${goal.name}`} />
      <div className="text-muted-foreground flex flex-wrap justify-between gap-2 text-sm">
        <span>{percentText(percent)}</span>
        <span>
          {missing > 0
            ? `Faltam ${formatBRL(missing)}`
            : 'Valor-alvo alcançado'}
        </span>
        <span className="text-foreground font-medium">
          {statusLabel(goal, currentMonth)}
        </span>
      </div>
      {showSplit && goal.investedCents !== null && (
        <div className="text-muted-foreground flex flex-wrap gap-x-4 text-sm">
          <span>{`Aportes próprios ${formatBRL(goal.investedCents)}`}</span>
          <span>{`Rendimentos ${formatBRL(goal.savedCents - goal.investedCents)}`}</span>
        </div>
      )}
      <p className="text-muted-foreground text-sm">
        {[
          `${formatBRL(goal.monthlyCents)}/mês`,
          goal.deadlineMonth
            ? `prazo ${formatShortMonth(goal.deadlineMonth)}`
            : 'sem prazo',
          goal.annualRate
            ? `rende ${percentText(goal.annualRate * 100)} ao ano`
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </Card>
  )
}

export function GoalDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const remove = useMutation({
    mutationFn: () => deleteGoal(id),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ['goals', id], exact: true })
      await queryClient.invalidateQueries({ queryKey: ['goals'] })
      toast.success('Meta excluída.')
      navigate('/metas')
    },
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(error, 'Não foi possível excluir a meta.'),
      ),
  })
  // While deleting and after it, the detail must not load again: it would answer 404
  // and flash the error before leaving the screen.
  const deleting = remove.isPending || remove.isSuccess
  const detail = useQuery({
    queryKey: ['goals', id],
    queryFn: () => getGoal(id),
    enabled: !deleting,
  })
  const list = useGoalsList()
  const currentMonth = todayInSaoPaulo().slice(0, 7)
  const freeSurplusCents = list.data?.freeSurplusCents ?? null

  const update = useMutation({
    mutationFn: (input: GoalUpdate) => updateGoal(id, input),
    onSuccess: async () => {
      await invalidateGoals(queryClient)
      toast.success('Meta atualizada.')
    },
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(error, 'Não foi possível atualizar a meta.'),
      ),
  })

  if (detail.isPending) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        <Skeleton className="h-48" aria-busy="true" />
      </div>
    )
  }
  if (detail.isError) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4 sm:p-6">
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-lg border p-4"
        >
          <p className="text-sm">Não foi possível carregar a meta.</p>
          <Button variant="outline" size="sm" onClick={() => detail.refetch()}>
            Tentar novamente
          </Button>
        </div>
        <Link to="/metas" className="text-sm underline">
          Voltar para as metas
        </Link>
      </div>
    )
  }

  const { goal } = detail.data
  const Icon = GOAL_CATEGORY_ICONS[goal.category]
  const open = goal.status === 'ACTIVE' || goal.status === 'PAUSED'

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <Link
        to="/metas"
        className="text-muted-foreground flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Metas
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-lg">
            <Icon className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-primary text-xs font-semibold uppercase tracking-wide">
              {GOAL_CATEGORY_LABELS[goal.category]}
            </p>
            <h1 className="text-xl font-semibold">{goal.name}</h1>
          </div>
        </div>
        {open && (
          <GoalContributionDialog
            goal={goal}
            freeSurplusCents={freeSurplusCents}
          />
        )}
      </div>

      {goal.mode === 'LINKED' && goal.sourcesMissing && (
        <p
          role="alert"
          className="border-destructive/40 text-destructive rounded-lg border p-3 text-sm"
        >
          {SOURCES_MISSING_TEXT}
        </p>
      )}

      <SavedHeader goal={goal} currentMonth={currentMonth} />
      {goal.status === 'ACTIVE' && (
        <GoalScenarios
          goal={goal}
          currentMonth={currentMonth}
          freeSurplusCents={freeSurplusCents}
        />
      )}
      <GoalHistoryChart detail={detail.data} currentMonth={currentMonth} />
      {goal.mode === 'MANUAL' && (
        <GoalContributionsTable
          goalId={goal.id}
          contributions={detail.data.contributions}
        />
      )}

      {editing && (
        <Card className="px-6 py-5">
          <h2 className="font-semibold">Editar meta</h2>
          <GoalForm
            goal={goal}
            submitLabel="Salvar"
            onSubmit={async (input) => {
              await updateGoal(goal.id, input)
              await invalidateGoals(queryClient)
              toast.success('Meta atualizada.')
              setEditing(false)
            }}
          />
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {open && (
          <Button variant="outline" onClick={() => setEditing((v) => !v)}>
            {editing ? 'Cancelar edição' : 'Editar'}
          </Button>
        )}
        {goal.status === 'ACTIVE' && (
          <Button
            variant="outline"
            disabled={update.isPending}
            onClick={() => update.mutate({ status: 'PAUSED' })}
          >
            Pausar
          </Button>
        )}
        {(goal.status === 'PAUSED' || goal.status === 'ARCHIVED') && (
          <Button
            variant="outline"
            disabled={update.isPending}
            onClick={() => update.mutate({ status: 'ACTIVE' })}
          >
            Retomar
          </Button>
        )}
        {goal.status !== 'ARCHIVED' && (
          <Button
            variant="outline"
            disabled={update.isPending}
            onClick={() => update.mutate({ status: 'ARCHIVED' })}
          >
            Arquivar
          </Button>
        )}
        <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
          Excluir
        </Button>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Excluir a meta ${goal.name}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              Os aportes lançados nela são apagados. O dinheiro nas contas e
              investimentos não muda.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => remove.mutate()}
            >
              Excluir meta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
