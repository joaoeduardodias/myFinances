import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { listSimulations } from '@/services/purchase-simulations'

import { simulationView } from './simulation-schema'

export async function getSimulations(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/advisor/simulations',
      {
        schema: {
          tags: ['Advisor'],
          summary: 'The newest purchase simulations with numbers recomputed from today.',
          operationId: 'getPurchaseSimulations',
          security: [{ bearerAuth: [] }],
          response: { 200: z.object({ simulations: z.array(simulationView) }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        return reply.send({ simulations: await listSimulations(userId, todayIso()) })
      },
    )
}
