import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { prisma } from '@/lib/prisma'

const MAX_DEPENDENTS = 20

const profileSchema = z.object({
  dependents: z.number().int().min(0).max(MAX_DEPENDENTS, `Informe de 0 a ${MAX_DEPENDENTS} dependentes.`).nullable(),
})

export async function updateAdvisorProfile(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .patch(
      '/advisor/profile',
      {
        schema: {
          tags: ['Advisor'],
          summary: 'Updates the advisor profile (dependents) used in the AI context.',
          operationId: 'updateAdvisorProfile',
          security: [{ bearerAuth: [] }],
          body: profileSchema,
          response: { 200: z.object({ profile: profileSchema }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const profile = await prisma.user.update({
          where: { id: userId },
          data: { dependents: request.body.dependents },
          select: { dependents: true },
        })
        return reply.send({ profile })
      },
    )
}
