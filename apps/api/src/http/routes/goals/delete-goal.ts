import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { deleteGoal } from '@/services/goal-commands'

export async function deleteGoalRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .delete(
      '/goals/:id',
      {
        schema: {
          tags: ['Goals'],
          summary: 'Deletes a savings goal with its contributions and snapshots.',
          operationId: 'deleteGoal',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.string().uuid() }),
          response: { 204: z.null() },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        await deleteGoal(userId, request.params.id)
        return reply.status(204).send(null)
      },
    )
}
