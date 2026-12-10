import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { setSimulationAlert } from '@/services/purchase-simulations'

import { simulationView } from './simulation-schema'

export async function setSimulationAlertRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .patch(
      '/advisor/simulations/:id/alert',
      {
        schema: {
          tags: ['Advisor'],
          summary: 'Turns on or off the "you can buy it now" alert of a simulation.',
          operationId: 'setPurchaseSimulationAlert',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.uuid() }),
          body: z.object({ active: z.boolean() }),
          response: { 200: z.object({ simulation: simulationView }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const simulation = await setSimulationAlert(userId, request.params.id, request.body.active, todayIso())
        return reply.send({ simulation })
      },
    )
}
