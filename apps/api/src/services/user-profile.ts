import { clearHiddenAnswers, EMPTY_PROFILE_ANSWERS, type ProfileAnswers } from '@myfinances/core/onboarding'

import type { ProfileUpdate } from '@/http/routes/profile/profile-schema'
import { prisma } from '@/lib/prisma'

export type StoredProfile = {
  answers: ProfileAnswers
  completedAt: Date | null
  dismissedAt: Date | null
}

const DEPENDENT_FIELDS = { name: true, kind: true, birthYear: true, monthlyCostCents: true } as const

type ProfileRow = NonNullable<Awaited<ReturnType<typeof prisma.userProfile.findUnique>>>

function answersOf(row: ProfileRow | null, dependents: ProfileAnswers['dependents']): ProfileAnswers {
  if (!row) return { ...EMPTY_PROFILE_ANSWERS, dependents }
  const { userId: _, completedAt: __, dismissedAt: ___, updatedAt: ____, ...answers } = row
  return { ...answers, dependents }
}

/** Respostas do onboarding; sem perfil, vazias (os dependentes antigos vêm da tabela). */
export async function loadProfileAnswers(userId: string): Promise<StoredProfile> {
  const [row, dependents] = await Promise.all([
    prisma.userProfile.findUnique({ where: { userId } }),
    prisma.dependent.findMany({ where: { userId }, orderBy: { position: 'asc' }, select: DEPENDENT_FIELDS }),
  ])
  return {
    answers: answersOf(row, dependents),
    completedAt: row?.completedAt ?? null,
    dismissedAt: row?.dismissedAt ?? null,
  }
}

/**
 * Junta a etapa enviada ao que estava salvo e anula o que a ramificação
 * esconde, para uma resposta antiga nunca sobreviver à troca (ex.: Casado →
 * Solteiro apaga a divisão das contas). Dependentes trocam a lista inteira.
 */
export async function saveProfile(userId: string, update: ProfileUpdate): Promise<StoredProfile> {
  const { complete, dismiss, dependents, ...fields } = update
  const now = new Date()
  return prisma.$transaction(async (tx) => {
    const current = await tx.userProfile.findUnique({ where: { userId } })
    const merged = clearHiddenAnswers({ ...answersOf(current, []), ...fields })
    const { dependents: _, ...columns } = merged
    const stamps = {
      ...(complete ? { completedAt: now } : {}),
      ...(dismiss ? { dismissedAt: now } : {}),
    }
    const row = await tx.userProfile.upsert({
      where: { userId },
      create: { userId, ...columns, ...stamps },
      update: { ...columns, ...stamps },
    })
    if (dependents) {
      await tx.dependent.deleteMany({ where: { userId } })
      await tx.dependent.createMany({ data: dependents.map((d, position) => ({ userId, ...d, position })) })
    }
    const saved =
      dependents ??
      (await tx.dependent.findMany({ where: { userId }, orderBy: { position: 'asc' }, select: DEPENDENT_FIELDS }))
    return { answers: answersOf(row, saved), completedAt: row.completedAt, dismissedAt: row.dismissedAt }
  })
}
