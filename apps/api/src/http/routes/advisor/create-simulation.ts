import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { createSimulation } from '@/services/purchase-simulations'

import { simulationInput, simulationView } from './simulation-schema'

export async function createSimulationRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .post(
      '/advisor/simulations',
      {
        schema: {
          tags: ['Advisor'],
          summary: 'Simulates a purchase by rule (no AI) and stores it.',
          operationId: 'createPurchaseSimulation',
          security: [{ bearerAuth: [] }],
          body: simulationInput,
          response: { 201: z.object({ simulation: simulationView }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const simulation = await createSimulation(userId, request.body, todayIso())
        return reply.status(201).send({ simulation })
      },
    )
}
