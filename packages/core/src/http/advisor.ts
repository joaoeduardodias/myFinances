import { getApi } from './client'

export type GoalTarget =
  | { kind: 'CATEGORY'; category: string; targetCents: number }
  | { kind: 'SAVINGS'; targetPercent: number }

/** `value` em centavos no teto de categoria e em % na sobra; `partial` é o mês atual. */
export interface GoalMonth {
  month: string
  value: number
  met: boolean
  partial: boolean
}

export interface AdvisorGoal {
  id: string
  target: GoalTarget
  startMonth: string
  /** Do mês em que foi aceita até o atual, mais antigo primeiro. */
  months: GoalMonth[]
}

export interface AdvisorMessage {
  role: 'USER' | 'ASSISTANT'
  text: string
  /** Metas que o consultor propôs nesta resposta. */
  proposals: GoalTarget[] | null
}

export interface Advisor {
  summary: { day: string; points: string[] } | null
  questionsAvailable: boolean
  /** Conversa dos últimos 7 dias, mais antiga primeiro. */
  messages: AdvisorMessage[]
  goals: AdvisorGoal[]
  profile: AdvisorProfile
}

export interface AdvisorProfile {
  /** `null` when not informed. */
  dependents: number | null
}

export function getAdvisor() {
  return getApi().get('advisor').json<Advisor>()
}

// A API espera o Gemini até 60 s, duas vezes em 503; os 10 s padrão do ky cortariam antes.
const ASK_TIMEOUT_MS = 130_000

export function askAdvisor(question: string) {
  return getApi()
    .post('advisor/questions', { json: { question }, timeout: ASK_TIMEOUT_MS })
    .json<{ answer: string | null; proposals: GoalTarget[] }>()
}

export async function clearAdvisorChat() {
  await getApi().delete('advisor/messages')
}

export function acceptAdvisorGoal(target: GoalTarget) {
  return getApi().post('advisor/goals', { json: target }).json<{ id: string }>()
}

export async function endAdvisorGoal(id: string) {
  await getApi().delete(`advisor/goals/${id}`)
}

export type PaymentMethod = 'CASH' | 'CARD' | 'BOOKLET'
export type PurchaseDecision = 'PENDING' | 'BOUGHT' | 'WAITING'

export interface SimulationInput {
  description: string
  totalCents: number
  installments: number
  paymentMethod: PaymentMethod
  /** `yyyy-mm-dd`, only for booklet. */
  firstDueDate?: string
}

/** Numbers computed by rule on the API; recomputed on every read. */
export interface PurchaseResult {
  installmentCents: number
  spendable: {
    beforeCents: number
    afterCents: number
    untilDate: string | null
    noIncomeConfigured: boolean
  }
  /** Median of the last closed months; `null` without history. */
  typicalSurplus: { beforeCents: number; afterCents: number } | null
  /** `months: 0` when it already fits; `null` when the surplus cannot save it. `month` is `YYYY-MM`. */
  wait: { months: number; month: string } | null
}

export interface PurchaseSimulation {
  id: string
  description: string
  totalCents: number
  installments: number
  paymentMethod: PaymentMethod
  firstDueDate: string | null
  decision: PurchaseDecision
  alertActive: boolean
  alertedAt: string | null
  recurrenceId: string | null
  comment: string | null
  createdAt: string
  result: PurchaseResult
}

type SimulationResponse = { simulation: PurchaseSimulation }

export function createSimulation(input: SimulationInput) {
  return getApi()
    .post('advisor/simulations', { json: input })
    .json<SimulationResponse>()
}

export function listSimulations() {
  return getApi()
    .get('advisor/simulations')
    .json<{ simulations: PurchaseSimulation[] }>()
}

export function decideSimulation(
  id: string,
  decision: 'BOUGHT' | 'WAITING',
  accountId?: string,
) {
  return getApi()
    .patch(`advisor/simulations/${id}/decision`, {
      json: { decision, accountId },
    })
    .json<SimulationResponse>()
}

export function setSimulationAlert(id: string, active: boolean) {
  return getApi()
    .patch(`advisor/simulations/${id}/alert`, { json: { active } })
    .json<SimulationResponse>()
}

/** Calls the AI on the API, so it waits as long as a chat question. */
export function commentSimulation(id: string) {
  return getApi()
    .post(`advisor/simulations/${id}/comment`, { timeout: ASK_TIMEOUT_MS })
    .json<{ comment: string | null }>()
}

export function getAdvisorSuggestions() {
  return getApi().get('advisor/suggestions').json<{ suggestions: string[] }>()
}

export function updateAdvisorProfile(dependents: number | null) {
  return getApi()
    .patch('advisor/profile', { json: { dependents } })
    .json<{ profile: AdvisorProfile }>()
}
