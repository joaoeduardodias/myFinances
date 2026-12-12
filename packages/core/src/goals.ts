import { annualToMonthlyRate } from './holdings'
import type { GoalDetail, SavingsGoal } from './http/goals'

/** Projeção que passa disso é tratada como "não chega". */
const MAX_GOAL_MONTHS = 600

export const GOALS_QUERY_KEY = 'goals'

export type GoalPace = 'ON_TRACK' | 'BEHIND' | 'NO_DEADLINE'
export type GoalTerm = 'SHORT' | 'MEDIUM' | 'LONG'

export type GoalScenario = {
  key: 'A' | 'B' | 'C'
  monthlyCents: number
  arrivalMonth: string | null
  monthsLeft: number | null
  interestCents: number | null
}

const monthlyRate = (annualRate: number | null) =>
  annualRate ? annualToMonthlyRate(annualRate) : 0

/** Saved amount after `months` monthly deposits made at the end of each month, compounded monthly. */
export function projectedBalance(input: {
  savedCents: number
  monthlyCents: number
  annualRate: number | null
  months: number
}): number {
  const rate = monthlyRate(input.annualRate)
  if (rate === 0) return input.savedCents + input.monthlyCents * input.months
  const growth = (1 + rate) ** input.months
  return Math.round(
    input.savedCents * growth + (input.monthlyCents * (growth - 1)) / rate,
  )
}

export function monthsToTarget(input: {
  savedCents: number
  targetCents: number
  monthlyCents: number
  annualRate: number | null
}): number | null {
  if (input.savedCents >= input.targetCents) return 0
  for (let months = 1; months <= MAX_GOAL_MONTHS; months++) {
    if (projectedBalance({ ...input, months }) >= input.targetCents)
      return months
  }
  return null
}

export function requiredMonthly(input: {
  savedCents: number
  targetCents: number
  annualRate: number | null
  months: number
}): number {
  const missing = input.targetCents - input.savedCents
  if (missing <= 0) return 0
  if (input.months <= 0) return missing
  const rate = monthlyRate(input.annualRate)
  if (rate === 0) return Math.ceil(missing / input.months)
  const growth = (1 + rate) ** input.months
  const stillMissing = input.targetCents - input.savedCents * growth
  return stillMissing <= 0 ? 0 : Math.ceil((stillMissing * rate) / (growth - 1))
}

export function monthAfter(month: string, count: number): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const index = year * 12 + (monthNumber - 1) + count
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

export function monthsBetween(from: string, to: string): number {
  const index = (month: string) => {
    const [year, monthNumber] = month.split('-').map(Number)
    return year * 12 + monthNumber - 1
  }
  return index(to) - index(from)
}

function monthsLeftAt(goal: SavingsGoal, monthlyCents: number) {
  return monthsToTarget({ ...goal, monthlyCents })
}

export function goalPace(goal: SavingsGoal, currentMonth: string): GoalPace {
  if (!goal.deadlineMonth) return 'NO_DEADLINE'
  const months = monthsLeftAt(goal, goal.monthlyCents)
  if (months === null) return 'BEHIND'
  return monthAfter(currentMonth, months) <= goal.deadlineMonth
    ? 'ON_TRACK'
    : 'BEHIND'
}

function deadlineMonthly(
  goal: SavingsGoal,
  currentMonth: string,
): number | null {
  if (!goal.deadlineMonth) return null
  return requiredMonthly({
    ...goal,
    months: monthsBetween(currentMonth, goal.deadlineMonth),
  })
}

function scenario(
  goal: SavingsGoal,
  currentMonth: string,
  key: GoalScenario['key'],
  monthlyCents: number,
) {
  const monthsLeft = monthsLeftAt(goal, monthlyCents)
  return {
    key,
    monthlyCents,
    monthsLeft,
    arrivalMonth:
      monthsLeft === null ? null : monthAfter(currentMonth, monthsLeft),
    interestCents:
      monthsLeft === null
        ? null
        : projectedBalance({ ...goal, monthlyCents, months: monthsLeft }) -
          goal.savedCents -
          monthlyCents * monthsLeft,
  }
}

/** A: current pace; B: meets the deadline (when it differs); C: current plus the whole free surplus. */
export function goalScenarios(
  goal: SavingsGoal,
  currentMonth: string,
  freeSurplusCents: number | null,
): GoalScenario[] {
  const scenarios: GoalScenario[] = [
    scenario(goal, currentMonth, 'A', goal.monthlyCents),
  ]
  const onDeadline = deadlineMonthly(goal, currentMonth)
  if (onDeadline !== null && onDeadline !== goal.monthlyCents) {
    scenarios.push(scenario(goal, currentMonth, 'B', onDeadline))
  }
  if (freeSurplusCents !== null && freeSurplusCents > 0) {
    scenarios.push(
      scenario(goal, currentMonth, 'C', goal.monthlyCents + freeSurplusCents),
    )
  }
  return scenarios
}

/** The behind goal with the nearest deadline gets what it lacks, up to the free surplus. */
export function pickOptimization(
  goals: SavingsGoal[],
  currentMonth: string,
  freeSurplusCents: number | null,
): { goalId: string; extraCents: number } | null {
  if (freeSurplusCents === null || freeSurplusCents <= 0) return null
  const behind = goals
    .filter(
      (g) => g.status === 'ACTIVE' && goalPace(g, currentMonth) === 'BEHIND',
    )
    .sort((a, b) =>
      (a.deadlineMonth ?? '').localeCompare(b.deadlineMonth ?? ''),
    )
  for (const goal of behind) {
    const extra = Math.min(
      (deadlineMonthly(goal, currentMonth) ?? 0) - goal.monthlyCents,
      freeSurplusCents,
    )
    if (extra > 0) return { goalId: goal.id, extraCents: extra }
  }
  return null
}

export function goalTerm(
  goal: SavingsGoal,
  currentMonth: string,
): GoalTerm | null {
  if (!goal.deadlineMonth) return null
  const months = monthsBetween(currentMonth, goal.deadlineMonth)
  if (months <= 12) return 'SHORT'
  return months <= 36 ? 'MEDIUM' : 'LONG'
}

export function homeGoals(goals: SavingsGoal[], count = 3): SavingsGoal[] {
  return goals
    .filter((g) => g.status === 'ACTIVE')
    .sort((a, b) =>
      (a.deadlineMonth ?? '9999-99').localeCompare(
        b.deadlineMonth ?? '9999-99',
      ),
    )
    .slice(0, count)
}

export type GoalPoint = { month: string; savedCents: number }

const MAX_PROJECTION_MONTHS = 60

/** Manual goals: running total of the contributions by month. Linked goals: the monthly snapshots. */
export function goalHistoryPoints({
  goal,
  contributions,
  snapshots,
}: GoalDetail): GoalPoint[] {
  if (goal.mode === 'LINKED') return snapshots
  const byMonth = new Map<string, number>()
  for (const c of contributions) {
    const month = c.date.slice(0, 7)
    const delta = c.kind === 'DEPOSIT' ? c.amountCents : -c.amountCents
    byMonth.set(month, (byMonth.get(month) ?? 0) + delta)
  }
  let running = 0
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, delta]) => {
      running += delta
      return { month, savedCents: running }
    })
}

/** Month-by-month projection from now until the target, capped at five years. */
export function goalProjectionPoints(
  goal: SavingsGoal,
  currentMonth: string,
): GoalPoint[] {
  const months = Math.min(
    monthsToTarget(goal) ?? MAX_PROJECTION_MONTHS,
    MAX_PROJECTION_MONTHS,
  )
  return Array.from({ length: months + 1 }, (_, n) => ({
    month: monthAfter(currentMonth, n),
    savedCents: projectedBalance({ ...goal, months: n }),
  }))
}
