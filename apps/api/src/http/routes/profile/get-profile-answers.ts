import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { loadReserve } from '@/services/reserve'
import { loadProfileAnswers, type StoredProfile } from '@/services/user-profile'

import { profileResponseSchema } from './profile-schema'

export async function profileResponse(userId: string, profile: StoredProfile) {
  const reserve = await loadReserve(userId, todayIso())
  return {
    answers: profile.answers,
    completedAt: profile.completedAt?.toISOString() ?? null,
    dismissedAt: profile.dismissedAt?.toISOString() ?? null,
    reserve: {
      targetMonths: reserve.targetMonths,
      reasons: reserve.reasons,
      savedCents: reserve.savedCents,
      essentialMedianCents: reserve.essentialMedianCents,
      targetCents: reserve.targetCents,
      estimated: reserve.estimated,
    },
  }
}

export async function getProfileAnswersRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/profile/answers',
      {
        schema: {
          tags: ['Profile'],
          summary: 'Onboarding answers, their status and the emergency reserve target they imply.',
          operationId: 'getProfileAnswers',
          security: [{ bearerAuth: [] }],
          response: { 200: profileResponseSchema },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        return reply.send(await profileResponse(userId, await loadProfileAnswers(userId)))
      },
    )
}
