import type { OnboardingAnswers } from '../onboarding'
import { getApi } from './client'

export type ReserveReason =
  | 'STABLE_INCOME'
  | 'SALARIED'
  | 'VARIABLE_INCOME'
  | 'DEFAULT'
  | 'DEPENDENTS'
  | 'SUPPORTS_FAMILY'

export interface ProfileAnswersResponse {
  answers: OnboardingAnswers
  completedAt: string | null
  dismissedAt: string | null
  reserve: {
    targetMonths: number
    reasons: ReserveReason[]
    savedCents: number
    essentialMedianCents: number
    /** Reserve in reais; `null` without spending data nor income. */
    targetCents: number | null
    /** True when `targetCents` comes from the income, not from spending. */
    estimated: boolean
  }
}

/** Uma etapa por vez: só os campos enviados mudam. */
export type ProfileAnswersUpdate = Partial<OnboardingAnswers> & {
  complete?: true
  dismiss?: true
}

export const profileAnswersQueryKey = ['profile-answers'] as const

/** Queries that carry the profile (family, style, reserve target): refresh them after saving answers. */
export const queriesUsingProfile = [
  ['advisor'],
  ['category-limits'],
  ['reports'],
] as const

export function getProfileAnswers() {
  return getApi().get('profile/answers').json<ProfileAnswersResponse>()
}

export function updateProfileAnswers(update: ProfileAnswersUpdate) {
  return getApi()
    .patch('profile/answers', { json: update })
    .json<ProfileAnswersResponse>()
}
