import { EMPTY_ONBOARDING_ANSWERS, type OnboardingAnswers } from '@myfinances/core/onboarding'

import type { ProfileUpdate } from '@/http/routes/profile/profile-schema'
import { prisma } from '@/lib/prisma'

export type StoredProfile = {
  answers: OnboardingAnswers
  completedAt: Date | null
  dismissedAt: Date | null
}

type ProfileRow = NonNullable<Awaited<ReturnType<typeof prisma.userProfile.findUnique>>>

/** Só as respostas do onboarding FINORA e o estilo; as colunas antigas ficam guardadas, sem uso. */
export function answersOf(row: ProfileRow | null): OnboardingAnswers {
  if (!row) return EMPTY_ONBOARDING_ANSWERS
  return {
    monthlyIncomeCents: row.monthlyIncomeCents,
    incomeRange: row.incomeRange,
    activities: row.activitiesAnswered ? row.activities : null,
    household: row.household,
    dependentsCount: row.dependentsCount,
    mainPriority: row.mainPriority,
    adviceStyle: row.adviceStyle,
  }
}

export async function loadProfileAnswers(userId: string): Promise<StoredProfile> {
  const row = await prisma.userProfile.findUnique({ where: { userId } })
  return { answers: answersOf(row), completedAt: row?.completedAt ?? null, dismissedAt: row?.dismissedAt ?? null }
}

/**
 * Grava só os campos que vieram: uma etapa nunca apaga outra, o estilo de
 * conselho nem as respostas do onboarding antigo.
 */
export async function saveProfile(userId: string, update: ProfileUpdate): Promise<StoredProfile> {
  const { complete, dismiss, activities, ...fields } = update
  const now = new Date()
  const columns = {
    ...fields,
    ...(activities === undefined ? {} : { activities: activities ?? [], activitiesAnswered: activities !== null }),
    ...(complete ? { completedAt: now } : {}),
    ...(dismiss ? { dismissedAt: now } : {}),
  }
  const row = await prisma.userProfile.upsert({
    where: { userId },
    create: { userId, ...columns },
    update: columns,
  })
  return { answers: answersOf(row), completedAt: row.completedAt, dismissedAt: row.dismissedAt }
}
