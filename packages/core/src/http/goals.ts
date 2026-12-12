import { getApi } from './client'

export type GoalCategory =
  | 'TRAVEL'
  | 'RESERVE'
  | 'ASSETS'
  | 'INVESTMENTS'
  | 'OTHER'
export type GoalMode = 'MANUAL' | 'LINKED'
export type GoalStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED'

export interface GoalSourceRef {
  kind: 'INVESTMENT' | 'ACCOUNT'
  id: string
  name: string
  balanceCents: number
}

export interface SavingsGoal {
  id: string
  name: string
  category: GoalCategory
  targetCents: number
  /** `YYYY-MM`; sem prazo quando nulo. */
  deadlineMonth: string | null
  monthlyCents: number
  /** Fração ao ano. */
  annualRate: number | null
  mode: GoalMode
  status: GoalStatus
  completedAt: string | null
  savedCents: number
  /** Só quando todas as fontes são investimentos com o aplicado conhecido. */
  investedCents: number | null
  sourcesMissing: boolean
  sources: GoalSourceRef[]
}

export interface GoalContribution {
  id: string
  kind: 'DEPOSIT' | 'WITHDRAWAL'
  amountCents: number
  date: string
  note: string | null
}

export interface GoalDetail {
  goal: SavingsGoal
  contributions: GoalContribution[]
  snapshots: { month: string; savedCents: number }[]
}

export interface GoalSources {
  investments: {
    id: string
    name: string
    institution: string | null
    issuer: string | null
    balanceCents: number
    investedCents: number | null
    rateLabel: string | null
    dueDate: string | null
    goalId: string | null
  }[]
  accounts: {
    id: string
    name: string
    balanceCents: number
    goalId: string | null
  }[]
}

export type GoalSourceInput = { investmentId: string } | { accountId: string }

export interface GoalInput {
  name: string
  category: GoalCategory
  targetCents: number
  deadlineMonth: string | null
  monthlyCents: number
  annualRate: number | null
  mode: GoalMode
  initialCents?: number
  sources?: GoalSourceInput[]
}

export type GoalUpdate = Partial<Omit<GoalInput, 'initialCents'>> & {
  status?: 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
}

export interface ContributionInput {
  kind: 'DEPOSIT' | 'WITHDRAWAL'
  amountCents: number
  date: string
  note?: string | null
}

export function listGoals() {
  return getApi()
    .get('goals')
    .json<{ goals: SavingsGoal[]; freeSurplusCents: number | null }>()
}

export function getGoal(id: string) {
  return getApi().get(`goals/${id}`).json<GoalDetail>()
}

export function createGoal(input: GoalInput) {
  return getApi().post('goals', { json: input }).json<{ id: string }>()
}

export async function updateGoal(id: string, update: GoalUpdate) {
  await getApi().patch(`goals/${id}`, { json: update })
}

export async function deleteGoal(id: string) {
  await getApi().delete(`goals/${id}`)
}

export function createContribution(goalId: string, input: ContributionInput) {
  return getApi()
    .post(`goals/${goalId}/contributions`, { json: input })
    .json<{ id: string }>()
}

export async function deleteContribution(
  goalId: string,
  contributionId: string,
) {
  await getApi().delete(`goals/${goalId}/contributions/${contributionId}`)
}

export function listGoalSources() {
  return getApi().get('goal-sources').json<GoalSources>()
}
