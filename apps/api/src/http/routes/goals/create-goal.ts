import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { createGoal } from '@/services/goal-commands'

import { createGoalInput } from './goal-schema'

export async function createGoalRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .post(
      '/goals',
      {
        schema: {
          tags: ['Goals'],
          summary: 'Creates a savings goal, manual or linked to Pluggy sources.',
          operationId: 'createGoal',
          security: [{ bearerAuth: [] }],
          body: createGoalInput,
          response: { 201: z.object({ id: z.string() }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const id = await createGoal(userId, request.body, todayIso())
        return reply.status(201).send({ id })
      },
    )
}
