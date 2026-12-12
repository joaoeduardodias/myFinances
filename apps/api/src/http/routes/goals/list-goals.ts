import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { freeSurplusCents } from '@/services/goal-commands'
import { loadGoals } from '@/services/goals'

import { goalView } from './goal-schema'

export async function listGoalsRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/goals',
      {
        schema: {
          tags: ['Goals'],
          summary: 'Lists the savings goals of the authenticated user with the free surplus.',
          operationId: 'listGoals',
          security: [{ bearerAuth: [] }],
          response: { 200: z.object({ goals: z.array(goalView), freeSurplusCents: z.number().int().nullable() }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const goals = await loadGoals(userId)
        return reply.send({ goals, freeSurplusCents: await freeSurplusCents(userId, goals, todayIso()) })
      },
    )
}
