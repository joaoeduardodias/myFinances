import { BadRequestError } from '@/http/routes/_errors/bad-request-error'
import { ConflictError } from '@/http/routes/_errors/conflict-error'
import { NotFoundError } from '@/http/routes/_errors/not-found-error'
import type {
  ContributionInput,
  CreateGoalInput,
  GoalSourceInput,
  UpdateGoalInput,
} from '@/http/routes/goals/goal-schema'
import { isEmptyPack } from '@/lib/advisor/pack'
import { medianSurplusCents } from '@/lib/advisor/purchase'
import { toDbDate } from '@/lib/db-date'
import { prisma } from '@/lib/prisma'
import { isUniqueViolation } from '@/lib/prisma-errors'
import type { IsoDate } from '@/lib/today'

import { completeReachedGoals, type GoalView, loadGoals, notifyGoalsCompleted } from './goals'
import { loadAdvisorPack } from './load-advisor-pack'

const GOAL_NOT_FOUND = 'Meta não encontrada.'
const SOURCE_TAKEN = new ConflictError('Essa fonte já está em outra meta.', { code: 'GOAL_SOURCE_TAKEN' })

/** Typical surplus (same median as "Posso comprar?") minus what active goals already plan to take. */
export async function freeSurplusCents(userId: string, goals: GoalView[], today: IsoDate): Promise<number | null> {
  const pack = await loadAdvisorPack(userId, today)
  if (isEmptyPack(pack)) return null
  const median = medianSurplusCents(pack.months, today.slice(0, 7), pack.historyStartMonth)
  if (median === null) return null
  const planned = goals.filter((g) => g.status === 'ACTIVE').reduce((sum, g) => sum + g.monthlyCents, 0)
  return median - planned
}

export async function loadGoalDetail(userId: string, goalId: string) {
  const [goal] = await loadGoals(userId, [goalId])
  if (!goal) throw new NotFoundError(GOAL_NOT_FOUND)
  const [contributions, snapshots] = await Promise.all([
    prisma.goalContribution.findMany({
      where: { goalId },
      select: { id: true, kind: true, amountCents: true, date: true, note: true },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.goalSnapshot.findMany({
      where: { goalId },
      select: { month: true, savedCents: true },
      orderBy: { month: 'asc' },
    }),
  ])
  return { goal, contributions, snapshots }
}

/** Ownership and "one goal per source": another user's source is 404, a taken one is 409. */
async function checkSources(userId: string, sources: GoalSourceInput[], goalId?: string): Promise<void> {
  const investmentIds = sources.flatMap((s) => (s.investmentId ? [s.investmentId] : []))
  const accountIds = sources.flatMap((s) => (s.accountId ? [s.accountId] : []))
  const [investments, accounts] = await Promise.all([
    prisma.investment.findMany({
      where: { id: { in: investmentIds }, userId },
      select: { goalSource: { select: { goalId: true } } },
    }),
    prisma.account.findMany({
      where: { id: { in: accountIds }, userId, type: 'BANK' },
      select: { goalSource: { select: { goalId: true } } },
    }),
  ])
  if (investments.length !== new Set(investmentIds).size || accounts.length !== new Set(accountIds).size) {
    throw new NotFoundError('Fonte não encontrada.')
  }
  const taken = [...investments, ...accounts].some((s) => s.goalSource && s.goalSource.goalId !== goalId)
  if (taken) throw SOURCE_TAKEN
}

async function settleCompletion(userId: string): Promise<void> {
  await notifyGoalsCompleted(userId, await completeReachedGoals(userId))
}

async function withSourceConflict<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    // Two requests racing for the same source: the unique index decides.
    if (isUniqueViolation(error)) throw SOURCE_TAKEN
    throw error
  }
}

export async function createGoal(userId: string, input: CreateGoalInput, today: IsoDate): Promise<string> {
  const { sources = [], initialCents, ...fields } = input
  await checkSources(userId, sources)
  const goal = await withSourceConflict(() =>
    prisma.savingsGoal.create({
      data: {
        ...fields,
        userId,
        sources: { create: sources },
        contributions: initialCents
          ? { create: { kind: 'DEPOSIT', amountCents: initialCents, date: toDbDate(today) } }
          : undefined,
      },
      select: { id: true },
    }),
  )
  await settleCompletion(userId)
  return goal.id
}

export async function updateGoal(userId: string, goalId: string, input: UpdateGoalInput): Promise<void> {
  const current = await prisma.savingsGoal.findFirst({
    where: { id: goalId, userId },
    select: { mode: true, _count: { select: { sources: true } } },
  })
  if (!current) throw new NotFoundError(GOAL_NOT_FOUND)
  const { sources, ...fields } = input
  const mode = fields.mode ?? current.mode
  if (mode === 'MANUAL' && sources?.length) throw new BadRequestError('Meta à mão não tem fontes.')
  const sourceCount = sources ? sources.length : current._count.sources
  if (mode === 'LINKED' && sourceCount === 0) throw new BadRequestError('Escolha ao menos uma fonte.')
  if (sources) await checkSources(userId, sources, goalId)

  const replaceSources = mode === 'MANUAL' || sources !== undefined
  await withSourceConflict(() =>
    prisma.$transaction(async (tx) => {
      await tx.savingsGoal.update({ where: { id: goalId }, data: fields })
      if (!replaceSources) return
      await tx.goalSource.deleteMany({ where: { goalId } })
      if (mode === 'LINKED' && sources) {
        await tx.goalSource.createMany({ data: sources.map((s) => ({ goalId, ...s })) })
      }
    }),
  )
  await settleCompletion(userId)
}

export async function deleteGoal(userId: string, goalId: string): Promise<void> {
  const { count } = await prisma.savingsGoal.deleteMany({ where: { id: goalId, userId } })
  if (count === 0) throw new NotFoundError(GOAL_NOT_FOUND)
}

export async function addContribution(
  userId: string,
  goalId: string,
  input: ContributionInput,
  today: IsoDate,
): Promise<string> {
  const [goal] = await loadGoals(userId, [goalId])
  if (!goal) throw new NotFoundError(GOAL_NOT_FOUND)
  if (goal.mode !== 'MANUAL') {
    throw new ConflictError('Na meta ligada o valor guardado vem da Pluggy.', { code: 'GOAL_NOT_MANUAL' })
  }
  if (input.date > today) throw new BadRequestError('A data não pode ser no futuro.')
  if (input.kind === 'WITHDRAWAL' && input.amountCents > goal.savedCents) {
    throw new BadRequestError('O resgate passa do valor guardado.', { code: 'WITHDRAWAL_EXCEEDS_SAVED' })
  }
  const created = await prisma.goalContribution.create({
    data: { goalId, kind: input.kind, amountCents: input.amountCents, date: toDbDate(input.date), note: input.note },
    select: { id: true },
  })
  await settleCompletion(userId)
  return created.id
}

export async function removeContribution(userId: string, goalId: string, contributionId: string): Promise<void> {
  const { count } = await prisma.goalContribution.deleteMany({
    where: { id: contributionId, goalId, goal: { userId } },
  })
  if (count === 0) throw new NotFoundError('Aporte não encontrado.')
}

export async function listGoalSources(userId: string) {
  const [investments, accounts] = await Promise.all([
    prisma.investment.findMany({
      where: { userId },
      include: {
        connection: { select: { institutionCode: true } },
        goalSource: { select: { goalId: true } },
      },
      orderBy: [{ balanceCents: 'desc' }, { name: 'asc' }],
    }),
    prisma.account.findMany({
      where: { userId, type: 'BANK' },
      include: { goalSource: { select: { goalId: true } } },
      orderBy: { name: 'asc' },
    }),
  ])
  return { investments, accounts }
}
