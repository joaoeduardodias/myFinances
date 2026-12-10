import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { commentSimulation } from '@/services/purchase-simulations'

export async function commentSimulationRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .post(
      '/advisor/simulations/:id/comment',
      {
        schema: {
          tags: ['Advisor'],
          summary: 'Asks the AI to comment the computed numbers; null when unavailable.',
          operationId: 'commentPurchaseSimulation',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.uuid() }),
          response: { 200: z.object({ comment: z.string().nullable() }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const comment = await commentSimulation(userId, request.params.id, todayIso(), { log: request.log })
        return reply.send({ comment })
      },
    )
}
