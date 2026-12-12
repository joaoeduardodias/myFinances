import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { fromDbDate } from '@/lib/db-date'
import { loadGoalDetail } from '@/services/goal-commands'

import { goalView } from './goal-schema'

export async function getGoalRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/goals/:id',
      {
        schema: {
          tags: ['Goals'],
          summary: 'Returns a savings goal with its contributions and monthly snapshots.',
          operationId: 'getGoal',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.string().uuid() }),
          response: {
            200: z.object({
              goal: goalView,
              contributions: z.array(
                z.object({
                  id: z.string(),
                  kind: z.enum(['DEPOSIT', 'WITHDRAWAL']),
                  amountCents: z.number().int(),
                  date: z.string(),
                  note: z.string().nullable(),
                }),
              ),
              snapshots: z.array(z.object({ month: z.string(), savedCents: z.number().int() })),
            }),
          },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const { goal, contributions, snapshots } = await loadGoalDetail(userId, request.params.id)
        return reply.send({
          goal,
          contributions: contributions.map((c) => ({ ...c, date: fromDbDate(c.date) })),
          snapshots,
        })
      },
    )
}
