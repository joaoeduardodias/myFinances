import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { decideSimulation } from '@/services/purchase-simulations'

import { simulationView } from './simulation-schema'

export async function decideSimulationRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .patch(
      '/advisor/simulations/:id/decision',
      {
        schema: {
          tags: ['Advisor'],
          summary: 'Records "bought" or "waiting"; a bought booklet creates the loan recurrence.',
          operationId: 'decidePurchaseSimulation',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.uuid() }),
          body: z.object({ decision: z.enum(['BOUGHT', 'WAITING']), accountId: z.uuid().optional() }),
          response: { 200: z.object({ simulation: simulationView }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const { decision, accountId } = request.body
        const simulation = await decideSimulation(userId, request.params.id, decision, todayIso(), accountId)
        return reply.send({ simulation })
      },
    )
}
