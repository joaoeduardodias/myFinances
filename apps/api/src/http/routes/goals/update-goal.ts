import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { updateGoal } from '@/services/goal-commands'

import { updateGoalInput } from './goal-schema'

export async function updateGoalRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .patch(
      '/goals/:id',
      {
        schema: {
          tags: ['Goals'],
          summary: 'Edits a savings goal: fields, sources, mode, pause, archive.',
          operationId: 'updateGoal',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.string().uuid() }),
          body: updateGoalInput,
          response: { 204: z.null() },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        await updateGoal(userId, request.params.id, request.body)
        return reply.status(204).send(null)
      },
    )
}
