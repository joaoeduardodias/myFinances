import { prisma } from '@/lib/prisma'
import { sendPush } from '@/lib/push'

import type { GoalCategory, GoalMode, GoalStatus } from '@/prisma/generated/client'

export type GoalSourceView = {
  kind: 'INVESTMENT' | 'ACCOUNT'
  id: string
  name: string
  balanceCents: number
}

export type GoalView = {
  id: string
  name: string
  category: GoalCategory
  targetCents: number
  deadlineMonth: string | null
  monthlyCents: number
  annualRate: number | null
  mode: GoalMode
  status: GoalStatus
  completedAt: Date | null
  savedCents: number
  /** Only when every source is an investment with a known invested amount. */
  investedCents: number | null
  /** A linked goal whose sources all left Pluggy. */
  sourcesMissing: boolean
  sources: GoalSourceView[]
}

const goalInclude = {
  sources: {
    select: {
      investment: { select: { id: true, name: true, balanceCents: true, investedCents: true } },
      account: { select: { id: true, name: true, balanceCents: true } },
    },
  },
  contributions: { select: { kind: true, amountCents: true } },
} as const

type GoalRow = Awaited<ReturnType<typeof findGoals>>[number]

function findGoals(userId: string, ids?: string[]) {
  return prisma.savingsGoal.findMany({
    where: { userId, ...(ids ? { id: { in: ids } } : {}) },
    include: goalInclude,
    orderBy: { createdAt: 'asc' },
  })
}

function toView(goal: GoalRow): GoalView {
  const { sources: sourceRows, contributions, userId: _userId, createdAt: _c, updatedAt: _u, ...fields } = goal
  const sources = sourceRows.flatMap((s): GoalSourceView[] => {
    if (s.investment) return [{ kind: 'INVESTMENT', ...pick(s.investment) }]
    if (s.account) return [{ kind: 'ACCOUNT', ...pick(s.account) }]
    return []
  })
  const linked = goal.mode === 'LINKED'
  const savedCents = linked
    ? sources.reduce((sum, s) => sum + s.balanceCents, 0)
    : contributions.reduce((sum, c) => sum + (c.kind === 'DEPOSIT' ? c.amountCents : -c.amountCents), 0)
  const invested = sourceRows.map((s) => s.investment?.investedCents ?? null)
  const investedCents =
    linked && invested.length > 0 && invested.every((v) => v !== null)
      ? invested.reduce<number>((sum, v) => sum + (v ?? 0), 0)
      : null

  return { ...fields, savedCents, investedCents, sourcesMissing: linked && sources.length === 0, sources }
}

function pick(source: { id: string; name: string; balanceCents: number }) {
  return { id: source.id, name: source.name, balanceCents: source.balanceCents }
}

export async function loadGoals(userId: string, ids?: string[]): Promise<GoalView[]> {
  return (await findGoals(userId, ids)).map(toView)
}

/** Marks as completed every active goal that reached its target; returns the ones that changed now. */
export async function completeReachedGoals(userId: string): Promise<{ id: string; name: string }[]> {
  const reached = (await loadGoals(userId)).filter(
    (g) => g.status === 'ACTIVE' && !g.sourcesMissing && g.savedCents >= g.targetCents,
  )
  if (reached.length === 0) return []
  // The status filter makes a concurrent run a no-op instead of a second completion.
  const completed: { id: string; name: string }[] = []
  for (const goal of reached) {
    const { count } = await prisma.savingsGoal.updateMany({
      where: { id: goal.id, userId, status: 'ACTIVE' },
      data: { status: 'COMPLETED', completedAt: new Date() },
    })
    if (count > 0) completed.push({ id: goal.id, name: goal.name })
  }
  return completed
}

export async function writeGoalSnapshots(userId: string, month: string): Promise<void> {
  const linked = (await loadGoals(userId)).filter((g) => g.mode === 'LINKED' && !g.sourcesMissing)
  await Promise.all(
    linked.map((g) =>
      prisma.goalSnapshot.upsert({
        where: { goalId_month: { goalId: g.id, month } },
        create: { goalId: g.id, month, savedCents: g.savedCents },
        update: { savedCents: g.savedCents },
      }),
    ),
  )
}

export async function notifyGoalsCompleted(userId: string, goals: { id: string; name: string }[]): Promise<void> {
  if (goals.length === 0) return
  const created = await prisma.notification.createManyAndReturn({
    data: goals.map((g) => ({
      userId,
      kind: 'GOAL_COMPLETED' as const,
      dedupeKey: `goal-completed:${g.id}`,
      title: `Você chegou lá: ${g.name}`,
      body: `A meta ${g.name} alcançou o valor-alvo.`,
    })),
    skipDuplicates: true,
    select: { id: true, title: true, body: true },
  })
  // Sem esperar: o envio sai da rede e não pode segurar quem chamou.
  void sendPush(userId, created)
}

/**
 * After a sync: month snapshot of linked goals, completion and its notice.
 * Goals are an extra: a failure here is logged and never undoes the sync.
 */
export async function syncGoalsSafely(userId: string, month: string): Promise<void> {
  try {
    await writeGoalSnapshots(userId, month)
    await notifyGoalsCompleted(userId, await completeReachedGoals(userId))
  } catch (error) {
    console.error('Failed to update savings goals after sync', { userId, error })
  }
}
