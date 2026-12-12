import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { removeContribution } from '@/services/goal-commands'

export async function deleteContributionRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .delete(
      '/goals/:id/contributions/:contributionId',
      {
        schema: {
          tags: ['Goals'],
          summary: 'Deletes a contribution of a manual savings goal.',
          operationId: 'deleteGoalContribution',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.string().uuid(), contributionId: z.string().uuid() }),
          response: { 204: z.null() },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        await removeContribution(userId, request.params.id, request.params.contributionId)
        return reply.status(204).send(null)
      },
    )
}
