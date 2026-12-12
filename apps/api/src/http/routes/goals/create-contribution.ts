import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { addContribution } from '@/services/goal-commands'

import { contributionInput } from './goal-schema'

export async function createContributionRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .post(
      '/goals/:id/contributions',
      {
        schema: {
          tags: ['Goals'],
          summary: 'Records a deposit or withdrawal on a manual savings goal.',
          operationId: 'createGoalContribution',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.string().uuid() }),
          body: contributionInput,
          response: { 201: z.object({ id: z.string() }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const id = await addContribution(userId, request.params.id, request.body, todayIso())
        return reply.status(201).send({ id })
      },
    )
}
